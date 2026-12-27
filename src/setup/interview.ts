import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { developerOf } from '../check/identity.js';
import { applyChanges } from '../install/changes.js';
import { clonesOf } from '../install/installation.js';
import { readText } from '../install/read-text.js';
import { findProject } from '../profile/find.js';
import { missingValues, valueAt, type MissingValue } from '../profile/missing.js';
import { parseProfile, type Command, type Profile } from '../profile/parse.js';
import { PROFILE_VALUES, type ValueDefinition, type ValueType } from '../profile/schema.js';
import { setPending, setValue } from '../profile/write.js';
import { runCommand } from './run-command.js';

/** A value to ask for. */
export interface Question extends MissingValue {
  /** Folder of the repository, when the value belongs to one that is cloned. */
  folder?: string;
  /** Command that records the answer. */
  answer: string;
}

export interface Next {
  /** The first missing value that nobody has taken; null when there is none. */
  value: Question | null;
  /** Number of missing values that nobody has taken. */
  remaining: number;
  /** Missing values that already have a recorded person. */
  pending: Question[];
  /** Person who works in this clone; null when the clone does not say it. */
  developer: string | null;
}

/** Says what the interview must ask next. The profile is its only state, so it can stop at any point. */
export function next(folder: string, only?: string): Next {
  const { root, profile } = open(folder);
  const ids = (profile.repos ?? []).map(({ id }) => id);
  if (only !== undefined && !ids.includes(only)) {
    throw new Error(`"${only}" is not a repository of the project: ${ids.join(', ')}`);
  }

  const taken = new Set((profile.pending ?? []).map(({ key }) => key));
  const questions = missingValues(profile)
    .filter(({ repo }) => only === undefined || repo === only)
    .map((value): Question => {
      const place = value.repo && folderOf(root, profile, value.repo);
      return { ...value, ...(place && { folder: place }), answer: answerTo(value.key) };
    });
  const free = questions.filter(({ key }) => !taken.has(key));
  const developer = developerOf(folder, (profile.team ?? []).map(({ id }) => id));
  return {
    value: free[0] ?? null,
    remaining: free.length,
    pending: questions.filter(({ key }) => taken.has(key)),
    developer: (developer.known && developer.id) || null,
  };
}

/** Records an answer written as words, because quotes inside an argument do not survive every shell. */
export function answer(folder: string, key: string, words: readonly string[], none: boolean): void {
  const { type } = definitionOf(open(folder).profile, key);
  const value = valueFrom(key, type, words, none);
  change(folder, (text) => setValue(text, key, value));
}

/** Records who must answer a value that nobody knows yet. */
export function postpone(folder: string, key: string, person: string): void {
  const { profile } = open(folder);
  definitionOf(profile, key);
  const team = (profile.team ?? []).map(({ id }) => id);
  if (!team.includes(person)) throw new Error(`"${person}" is not in the team: ${team.join(', ')}`);
  change(folder, (text) => setPending(text, key, person));
}

/** Records that a repository has no such command, and why. */
export function skip(folder: string, key: string, reason: string): void {
  commandOf(open(folder).profile, key);
  change(folder, (text) => setValue(text, key, { notApplicable: reason }));
}

/**
 * Runs a command in its repository and records it as verified when it starts, whatever its result is.
 * Without a command, it checks the recorded one. Returns the exit code of the command.
 */
export async function verify(
  folder: string,
  key: string,
  proposed: string | undefined,
  output: { out(text: string): void; err(text: string): void },
): Promise<number> {
  const { root, profile } = open(folder);
  const { repo, recorded } = commandOf(profile, key);
  if (definitionOf(profile, key).type === 'server') {
    throw new Error(`${key} does not end by itself, so it is recorded without running it: ${answerTo(key)}`);
  }
  const run = proposed ?? (recorded && 'run' in recorded ? recorded.run : undefined);
  if (run === undefined) throw new Error(`${key} has no command. Usage: ${answerTo(key)}`);
  const place = folderOf(root, profile, repo);
  if (!place) throw new Error(`${repo} is not cloned, so its command cannot run`);

  const { started, exitCode } = await runCommand(run, place, output);
  if (!started) {
    // The recorded command may have worked before, and its date would now say something false.
    if (proposed === undefined) change(folder, (text) => setValue(text, key, { run }));
    throw new Error(`"${run}" could not start in ${place}, so it is not verified`);
  }
  change(folder, (text) => setValue(text, key, { run, verified: today() }));
  return exitCode;
}

function open(folder: string): { root: string; file: string; text: string; profile: Profile } {
  const { root, profile: file } = findProject(folder);
  const text = readText(file);
  return { root, file, text, profile: parseProfile(text) };
}

/** Reads the profile again, because a command can take long and another person can write meanwhile. */
function change(folder: string, edit: (text: string) => string): void {
  const { root, file, text } = open(folder);
  applyChanges(root, [{ path: file, content: edit(text) }]);
}

function definitionOf(profile: Profile, key: string): ValueDefinition {
  const [, id, name] = /^repos\.([^.]+)\.(.+)$/.exec(key) ?? [];
  const found =
    id === undefined
      ? PROFILE_VALUES.find((value) => value.scope === 'project' && value.key === key)
      : profile.repos?.some((repo) => repo.id === id) &&
        PROFILE_VALUES.find((value) => value.scope === 'repository' && value.key === name);
  if (!found) throw new Error(`"${key}" is not a value of the profile`);
  return found;
}

function commandOf(profile: Profile, key: string): { repo: string; recorded: Command | undefined } {
  const { type, key: name } = definitionOf(profile, key);
  const repository = profile.repos?.find(({ id }) => key.startsWith(`repos.${id}.`));
  if ((type !== 'command' && type !== 'server') || !repository) throw new Error(`${key} is not a command`);
  return { repo: repository.id, recorded: (valueAt(repository, name) ?? undefined) as Command | undefined };
}

function folderOf(root: string, profile: Profile, id: string): string | undefined {
  if (profile.repos?.find((repo) => repo.id === id)?.path === '.') return root;
  const clone = clonesOf(root, profile).find((repo) => repo.id === id);
  return clone && existsSync(join(root, clone.path)) ? join(root, clone.path) : undefined;
}

const INIT = 'npx --no guild init --answers <file>';

/** How each type is written after `guild profile set <key>`. */
const WORDS: Record<ValueType, string> = {
  text: '"<text>"',
  texts: '"<item>" "<item>", or --none',
  terms: '"<term=meaning>" "<term=meaning>", or --none',
  dates: '"<2027-01-31=meaning>" "<2027-01-31=meaning>", or --none',
  person: '<id>',
  host: 'github',
  command: '"<command>"',
  ports: '"<NAME=number>" "<NAME=number>", or --none',
  server: '"<command>"',
  people: '',
  repositories: '',
};

function answerTo(key: string): string {
  const name = key.replace(/^repos\.[^.]+\./, '');
  const type = PROFILE_VALUES.find((value) => value.key === name)?.type ?? 'text';
  if (type === 'people' || type === 'repositories') return INIT;
  // A command is proven before it is recorded.
  return `npx --no guild profile ${type === 'command' ? 'verify' : 'set'} ${key} ${WORDS[type]}`;
}

function valueFrom(key: string, type: ValueType, words: readonly string[], none: boolean): unknown {
  switch (type) {
    case 'people':
    case 'repositories':
      throw new Error(`"${key}" changes with ${INIT}`);
    case 'texts':
    case 'terms':
    case 'dates':
    case 'ports':
      if (none === words.length > 0) {
        throw new Error(`Usage: guild profile set ${key} ${WORDS[type]}`);
      }
      if (type === 'texts') return words;
      return words.map((word) => {
        const at = word.indexOf('=');
        if (at < 1) throw new Error(`"${word}" must have the form ${WORDS[type].split(' ')[0]}`);
        const name = word.slice(0, at).trim();
        const meaning = word.slice(at + 1).trim();
        if (type === 'ports') return { name, port: Number(meaning) };
        return { [type === 'terms' ? 'term' : 'date']: name, meaning };
      });
    default:
      if (none || words.length !== 1) {
        throw new Error(`${key} needs one answer: guild profile set ${key} ${WORDS[type]}`);
      }
      return type === 'command' || type === 'server' ? { run: words[0] } : words[0];
  }
}

/** The date of this machine, not the one of UTC. */
function today(): string {
  const now = new Date();
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
