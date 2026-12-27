import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Output } from '../cli.js';
import { git } from '../board/folder.js';
import { staysInside } from '../install/changes.js';

/** The file that Claude Code also reads for the worktrees that it creates. */
const LIST = '.worktreeinclude';

/**
 * Copies to a worktree the files of the main checkout that the list names and that are missing there. It shows only
 * their paths, because they can have credentials.
 */
export function copyLocalFiles(from: string, to: string, listIn: string, { out }: Output): void {
  const list = join(listIn, LIST);
  if (!existsSync(list)) return;
  const named = split(git(from, 'ls-files', '--others', '--ignored', '-z', `--exclude-from=${list}`));
  const absent = named.filter((file) => lstatSync(join(to, file), { throwIfNoEntry: false }) === undefined);
  // The branch can be older than the rule that ignores the file, and there Git would add it to a commit.
  const ignored = new Set(ignoredIn(to, absent));
  const root = realpathSync.native(to);
  for (const file of absent) {
    const problem = ignored.has(file) ? copy(join(from, file), join(to, file), root) : 'Git does not ignore it there';
    out(problem === undefined ? `copied  ${file}\n` : `not copied  ${file}: ${problem}\n`);
  }
}

function copy(source: string, target: string, root: string): string | undefined {
  if (!staysInside(root, target)) return 'its folder is a link that leads outside of the worktree';
  // The project can have links to its local files.
  if (!statSync(source, { throwIfNoEntry: false })?.isFile()) return 'it is not a file';
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target, constants.COPYFILE_EXCL);
  return undefined;
}

function ignoredIn(folder: string, files: readonly string[]): string[] {
  if (files.length === 0) return [];
  try {
    return split(git(folder, { input: files.join('\0') }, 'check-ignore', '-z', '--stdin'));
  } catch (error) {
    // Git ends with 1 when it ignores none of them.
    if ((error as Error & { cause?: { status?: number } }).cause?.status === 1) return [];
    throw error;
  }
}

const split = (text: string): string[] => text.split('\0').filter((file) => file !== '');
