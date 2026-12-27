import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { git, runGit, scopeOf } from './folder.js';
import { valuesOf } from './tasks.js';

/** Backlog.md runs its text as a program when the status of a task changes. */
export const PROGRAM = 'onStatusChange';

/** A name between quotes can have its letters written with codes. */
const SUSPECT = new RegExp(`${PROGRAM}|\\\\([xuU]|\\s*$)`, 'm');

/** With them, Git writes other text than the one that Guild checks. */
const CONVERSIONS = ['working-tree-encoding', 'filter'];

interface Entry {
  mode: string;
  blob: string;
  file: string;
}

/**
 * Stops when a version of the board has a program. Guild brings that version without a review, also at session start,
 * so whoever can push to the main branch would run it on the machine of each person. What cannot be checked is refused.
 */
export function refusePrograms(folder: string, revision: string): void {
  const files = filesIn(folder, revision);
  const link = files.find(({ mode }) => !mode.startsWith('100'));
  if (link) throw refused(`${link.file} is a link and not a file`);

  // Git takes a folder with that file as a repository, and runs the programs of its settings.
  const inner = files.find(({ file }) => /(^|\/)HEAD$/i.test(file));
  if (inner) throw refused(`${inner.file} makes a Git repository inside the board`);

  const texts = files.filter(({ file }) => isTask(file) || isSettings(file));
  const converted = convertedFile(folder, revision, texts);
  if (converted) throw refused(`${converted.file} has ${converted.name} in .gitattributes`);

  for (const [file, bytes] of contentsOf(folder, texts)) {
    // Backlog.md reads it by its first bytes.
    if (/^(\xFF\xFE|\xFE\xFF)/.test(bytes.toString('latin1', 0, 2))) throw refused(`${file} is in UTF-16`);
    if (hasProgram(file, bytes.toString())) {
      throw refused(`${file} has ${PROGRAM}, which would run a program on this machine, or a header that is not valid`);
    }
  }
}

function refused(reason: string): Error {
  return new Error(`${reason}, so Guild does not use this version of the board. Correct it in the main branch with Git`);
}

const isTask = (file: string): boolean => /\.md$/i.test(file);
const isSettings = (file: string): boolean => /\.ya?ml$/i.test(file);

/** Whether a task or the settings have a program. The text and the title of a task can speak of it. */
export function hasProgram(file: string, text: string): boolean {
  if (!SUSPECT.test(text)) return false;
  // Backlog.md accepts the name of a language after the first line of the header.
  const header = isTask(file) ? /^\uFEFF?\s*---[^\r\n]*[\r\n]([^]*?)([\r\n]---|$(?![^]))/.exec(text)?.[1] : text;
  if (header === undefined) return false;
  try {
    const values: unknown = isTask(file) ? valuesOf(header) : parse(text, { uniqueKeys: false });
    if (values !== undefined) return hasKey(values);
  } catch {
    // Backlog.md can read what this library does not.
  }
  return SUSPECT.test(header);
}

/** Looks at every level, because a YAML reference can bring a value from another one. */
function hasKey(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, inside]) => key === PROGRAM || hasKey(inside));
}

/** The files of the board. On macOS and Windows, a name in another case is the same file. */
function filesIn(folder: string, revision: string): Entry[] {
  const names = scopeOf(folder, revision).map((name) => name.toLowerCase());
  return runGit(folder, ['ls-tree', '-r', '-z', '--full-tree', revision])
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [mode, , blob] = line.split(/[ \t]/) as [string, string, string];
      return { mode, blob, file: line.slice(line.indexOf('\t') + 1) };
    })
    .filter(({ file }) => names.some((name) => `${file.toLowerCase()}/`.startsWith(`${name}/`)));
}

/** Reads all of them with one Git, because one for each file would be slow. */
function contentsOf(folder: string, files: readonly Entry[]): [file: string, bytes: Buffer][] {
  if (files.length === 0) return [];
  const input = files.map(({ blob }) => `${blob}\n`).join('');
  const answer = Buffer.from(git(folder, { input, encoding: 'latin1' }, 'cat-file', '--batch'), 'latin1');
  let at = 0;
  return files.map(({ file }) => {
    // Before each content there is a line that ends with its size.
    const start = answer.indexOf('\n', at) + 1;
    const size = Number(answer.toString('latin1', at, start).trim().split(' ')[2]);
    at = start + size + 1;
    return [file, answer.subarray(start, start + size)];
  });
}

function convertedFile(folder: string, revision: string, files: readonly Entry[]) {
  if (files.length === 0) return undefined;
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
