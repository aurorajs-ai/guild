import { parse } from 'yaml';
import { runGit, scopeOf } from './folder.js';
import { valuesOf } from './tasks.js';

/** Backlog.md runs its text as a program when the status of a task changes. */
export const PROGRAM = 'onStatusChange';

/**
 * Stops when a version of the board has a program. Guild brings that version without a review, also at session start,
 * so whoever can push to the main branch would run it on the machine of each person.
 */
export function refusePrograms(folder: string, revision: string): void {
  // A name between quotes can have its letters written with codes.
  const pattern = `${PROGRAM}|\\\\([xuU]|[[:space:]]*$)`;
  const args = ['grep', '--name-only', '-z', '--text', '-E', '-e', pattern, revision, '--', ...scopeOf(folder, revision)];
  let found: string;
  try {
    found = runGit(folder, ['--literal-pathspecs', ...args]);
  } catch (error) {
    // Git ends with 1 when no file has it.
    if ((error as { cause?: { status?: number } }).cause?.status === 1) return;
    throw error;
  }
  const files = found.split('\0').filter(Boolean).map((name) => name.slice(revision.length + 1));
  const file = files.find((name) => hasProgram(name, runGit(folder, ['show', `${revision}:${name}`])));
  if (file === undefined) return;
  throw new Error(
    `${file} has ${PROGRAM}, which would run a program on this machine, so Guild does not use this version of the ` +
      'board. Remove that line from the main branch with Git',
  );
}

/** Whether a file of the board has a program. The text of a task can speak of it. */
export function hasProgram(file: string, text: string): boolean {
  const isTask = file.endsWith('.md');
  const header = isTask ? /^\uFEFF?\s*---[ \t]*\r?\n([^]*?)\r?\n---/.exec(text)?.[1] : text;
  if (header === undefined) return false;
  let values: unknown;
  try {
    values = isTask ? valuesOf(header) : parse(text, { uniqueKeys: false });
  } catch {
    // Backlog.md can read what is not valid YAML.
  }
  if (values !== null && typeof values === 'object') return PROGRAM in values;
  return header.includes(PROGRAM);
}
