import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import type { Output } from '../cli.js';
import { programOf } from '../package.js';
import { boardFiles, CONFIG, boardFolder, fetch, git, refresh, withLock, type BoardFolder } from './folder.js';

export interface Result {
  code: number;
  out: string;
  err: string;
}

/** Runs Backlog.md in a folder. */
type Program = (args: readonly string[], folder: string) => Result;

export interface RunOptions {
  output: Output;
  program?: Program;
}

const ATTEMPTS = 3;

/** They stay open, or they set up the project, so they are not one change that can be shared. */
const NOT_A_CHANGE = ['board', 'browser', 'init', 'mcp'];

/**
 * Runs a command of Backlog.md on the last version of the main branch and shares its result. If it cannot be
 * shared, the folder stays as the remote is. Returns the exit code of the command.
 */
export function runOnBoard(
  args: readonly string[],
  folder: string,
  { output, program = backlog }: RunOptions,
): number {
  const [name = ''] = args;
  if (name === '' || NOT_A_CHANGE.includes(name)) {
    throw new Error(`"guild board run" does not run "${name}". Use it to read and change tasks`);
  }
  const board = boardFolder(folder);
  return withLock(board, () => {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const base = refresh(board);
      const files = boardFiles(board.path);
      let shared: boolean;
      let result: Result;
      try {
        result = program(args, board.path);
        shared = result.code !== 0 || share(board, base, files);
      } finally {
        // Also what the command wrote outside of the board. After a push it is already in the remote.
        clean(board);
      }
      if (!shared) continue;
      output.out(result.out);
      output.err(result.err);
      return result.code;
    }
    throw new Error('Other people are changing the board at this moment, so nothing was changed. Try again');
  });
}

/** Commits and pushes the change of a command. Returns false when it must run again on a newer version. */
function share({ path, branch }: BoardFolder, base: string, files: readonly string[]): boolean {
  git(path, 'add', '--all', '--', ...files);
  const changes = git(path, 'diff', '--cached', '--name-status', '--no-renames', '-z', base);
  if (changes === '') return true;
  git(path, 'commit', '--quiet', '--allow-empty', '-m', messageOf(changes));

  const commit = git(path, 'rev-parse', 'HEAD').trim();
  let reason: Error;
  try {
    git(path, 'push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`);
    return true;
  } catch (error) {
    reason = error as Error;
  }

  const remote = fetch(path, branch);
  // The connection can end after the remote accepted the push.
  if (git(path, 'merge-base', commit, remote).trim() === commit) return true;
  if (remote === base) {
    throw new Error(
      `The change was not shared, so it was not made. The team needs to push to ${branch} without a pull ` +
        `request. The remote said:\n${reason.message}`,
    );
  }
  // A command that runs again could replace what another person has just written. Backlog.md writes its data
  // version in the settings by itself, and that is not the text of anybody.
  const theirs = git(path, 'diff', '--name-only', '--no-renames', '-z', base, remote).split('\0');
  const both = entriesOf(changes)
    .filter(({ status, file }) => status !== 'A' && file !== CONFIG && theirs.includes(file))
    .map(({ file }) => titleOf(file));
  if (both.length > 0) {
    throw new Error(`${both.join(', ')} changed in the meantime, so nothing was changed. Read it again`);
  }
  return false;
}

function clean(board: BoardFolder): void {
  git(board.path, 'reset', '--quiet', '--hard', `refs/remotes/origin/${board.branch}`);
  git(board.path, 'clean', '--quiet', '-d', '--force');
}

const VERBS: Record<string, string> = { A: 'add', M: 'change', D: 'remove' };

function messageOf(changes: string): string {
  const [first, ...others] = entriesOf(changes);
  const more = others.length > 0 ? ` and ${others.length} more` : '';
  // GitHub does not start the checks of the code for a change of the tasks.
  return `chore(board): ${VERBS[first?.status ?? ''] ?? 'change'} ${titleOf(first?.file ?? '')}${more} [skip ci]`;
}

/** Reads pairs of status and file. */
function entriesOf(changes: string): { status: string; file: string }[] {
  const parts = changes.split('\0');
  const entries = [];
  for (let at = 0; at + 1 < parts.length; at += 2) entries.push({ status: parts[at]!, file: parts[at + 1]! });
  return entries;
}

function titleOf(file: string): string {
  return basename(file, '.md');
}

/** Runs the version of Backlog.md that Guild fixes. */
export function backlog(args: readonly string[], folder: string): Result {
  const { error, status, stdout, stderr } = spawnSync(
    process.execPath,
    [programOf('backlog.md', 'backlog', 'Backlog.md'), ...args],
    { cwd: folder, encoding: 'utf8', input: '', maxBuffer: 64 * 1024 * 1024 },
  );
  if (error) throw error;
  // A signal has no code.
  return { code: status ?? 1, out: stdout, err: stderr };
}
