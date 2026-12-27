import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { git, runGit, scopeOf } from './folder.js';
import { CONFIG } from './settings.js';
import { valuesOf } from './tasks.js';

/** Backlog.md runs its text as a program when the status of a task changes. */
export const PROGRAM = 'onStatusChange';

/** With them, Git writes other text than the one that Guild checks. */
const CONVERSIONS = ['working-tree-encoding', 'filter'];

/** A name between quotes can have its letters written with codes. */
const SUSPECT = `${PROGRAM}|\\\\([xuU]|[[:space:]]*$)`;

/**
 * Stops when a version of the board has a program. Guild brings that version without a review, also at session start,
 * so whoever can push to the main branch would run it on the machine of each person. What cannot be checked is refused.
 */
export function refusePrograms(folder: string, revision: string): void {
  const scope = scopeOf(folder, revision);
  const files = filesIn(folder, revision, scope);
  const link = files.find(({ mode }) => !mode.startsWith('100'));
  if (link) throw refused(`${link.file} is a link and not a file`);

  const converted = convertedFile(folder, revision, files);
  if (converted) throw refused(`${converted.file} has ${converted.name} in .gitattributes`);

  const found = filesWith(folder, revision, SUSPECT, scope.map((name) => `:(top,literal)${name}`));
  const file = found.find((name) => hasProgram(name, runGit(folder, ['show', `${revision}:${name}`])));
  if (file) throw refused(`${file} has ${PROGRAM}, which would run a program on this machine`);
}

function refused(reason: string): Error {
  return new Error(`${reason}, so Guild does not use this version of the board. Correct it in the main branch with Git`);
}

/** Whether a file of the board has a program. The text and the title of a task can speak of it. */
export function hasProgram(file: string, text: string): boolean {
  const isTask = /\.md$/i.test(file);
  if (!isTask && file !== CONFIG && !/(^|\/)config\.ya?ml$/.test(file)) return false;
  // Backlog.md accepts the name of a language after the first line of the header.
  const header = isTask ? /^\uFEFF?\s*---[^\r\n]*[\r\n]([^]*?)([\r\n]---|$(?![^]))/.exec(text)?.[1] : text;
  if (header === undefined) return false;
  try {
    const values: unknown = isTask ? valuesOf(header) : parse(text, { uniqueKeys: false });
    if (values !== undefined) return hasKey(values);
  } catch {
    // Backlog.md can read what this library does not.
  }
  return new RegExp(`${PROGRAM}|\\\\([xuU]|\\s*$)`, 'm').test(header);
}

/** Looks at every level, because a YAML reference can bring a value from another one. */
function hasKey(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, inside]) => key === PROGRAM || hasKey(inside));
}

function filesIn(folder: string, revision: string, scope: readonly string[]): { mode: string; file: string }[] {
  const args = ['--literal-pathspecs', 'ls-tree', '-r', '-z', '--full-tree', revision, '--', ...scope];
  return runGit(folder, args)
    .split('\0')
    .filter(Boolean)
    .map((line) => ({ mode: line.slice(0, 6), file: line.slice(line.indexOf('\t') + 1) }));
}

function convertedFile(folder: string, revision: string, files: readonly { file: string }[]) {
  if (filesWith(folder, revision, CONVERSIONS.join('|'), [':(top,glob)**/.gitattributes']).length === 0) return undefined;
  const place = mkdtempSync(join(tmpdir(), 'guild-'));
  try {
    const index = join(place, 'index');
    git(folder, { index }, 'read-tree', revision);
    const input = files.map(({ file }) => `${file}\0`).join('');
    const answer = git(folder, { index, input }, 'check-attr', '--cached', '--stdin', '-z', ...CONVERSIONS).split('\0');
    for (let at = 0; at + 2 < answer.length; at += 3) {
      const [file, name, value] = answer.slice(at, at + 3) as [string, string, string];
      if (value !== 'unspecified' && value !== 'unset') return { file, name };
    }
    return undefined;
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
}

function filesWith(folder: string, revision: string, pattern: string, scope: readonly string[]): string[] {
  const args = ['grep', '--name-only', '-z', '--text', '-E', '-e', pattern, revision, '--', ...scope];
  try {
    const found = runGit(folder, args).split('\0').filter(Boolean);
    return found.map((name) => name.slice(revision.length + 1));
  } catch (error) {
    // Git ends with 1 when no file has it.
    if ((error as { cause?: { status?: number } }).cause?.status === 1) return [];
    throw error;
  }
}
