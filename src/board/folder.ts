import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'yaml';
import { findProject, repositoryOf } from '../profile/find.js';
import { parseProfile } from '../profile/parse.js';

/** The folder of Guild that always has the main branch of the remote. */
export interface BoardFolder {
  path: string;
  /** Main branch of the project. */
  branch: string;
  /** File that a process has while it uses the folder. */
  lock: string;
}

/** Settings of Backlog.md in the root of a project. */
export const CONFIG = 'backlog.config.yml';

const LOCK_WAIT = 60_000;

/** Finds the folder of the board of a project, from any of its checkouts. It does not create it. */
export function boardFolder(folder: string): BoardFolder {
  const { profile: file, repo } = findProject(folder);
  const { repos } = parseProfile(readFileSync(file, 'utf8'));
  if (repo !== undefined || (repos?.length ?? 0) > 1) {
    throw new Error('The board is not available yet in a project with several repositories');
  }
  const branch = repos?.[0]?.branch;
  if (!branch) throw new Error(`The profile does not say the main branch of the repository. See ${file}`);

  const { main } = repositoryOf(folder);
  const common = git(main, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim();
  return { path: join(main, '.guild', 'board'), branch, lock: join(common, 'guild-board.lock') };
}

/** Creates the folder when it is absent and moves it to the last commit of the remote, which it returns. */
export function refresh(board: BoardFolder): string {
  const { path, branch } = board;
  const main = join(path, '..', '..');
  if (existsSync(path)) {
    const left = pendingFiles(path);
    if (left.length > 0) {
      throw new Error(`${path} has changes that are not shared: ${left.join(', ')}. Share or remove them first`);
    }
  }
  const commit = fetch(main, branch);
  // `--force` accepts a folder that somebody deleted without telling Git.
  if (!existsSync(path)) git(main, 'worktree', 'add', '--quiet', '--force', '--detach', path, commit);
  else git(path, 'reset', '--quiet', '--hard', commit);
  return commit;
}

/** Brings the main branch of the remote and returns its commit. */
export function fetch(folder: string, branch: string): string {
  const tracking = `refs/remotes/origin/${branch}`;
  try {
    git(folder, 'fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${branch}:${tracking}`);
  } catch (error) {
    throw new Error(`The board could not be read from origin. Git said:\n${(error as Error).message}`, {
      cause: error,
    });
  }
  return git(folder, 'rev-parse', tracking).trim();
}

/** The files of the board that Git must share: the configuration and the folder of the tasks. */
export function boardFiles(path: string): string[] {
  if (existsSync(join(path, CONFIG))) {
    const { backlog_directory: own } = (parse(readFileSync(join(path, CONFIG), 'utf8')) ?? {}) as {
      backlog_directory?: unknown;
    };
    if (typeof own === 'string' && existsSync(join(path, own))) return [CONFIG, own];
  }
  const files = [CONFIG, 'backlog', '.backlog'].filter((name) => existsSync(join(path, name)));
  if (files.length === 0) {
    throw new Error('The main branch has no board. Run "guild init" and merge its files');
  }
  return files;
}

/** Runs an action while no other process of this machine uses the folder. */
export function withLock<T>({ lock }: BoardFolder, action: () => T): T {
  const limit = Date.now() + LOCK_WAIT;
  while (!take(lock)) {
    if (Date.now() > limit) {
      throw new Error(`Another session is using the board. If there is none, delete ${lock}`);
    }
    // The commands of Guild do one thing at a time, so the process has nothing else to do.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  try {
    return action();
  } finally {
    rmSync(lock, { force: true });
  }
}

function take(lock: string): boolean {
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
    return true;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    // Windows reports a file that another process is deleting as one without permission.
    if (code !== 'EEXIST' && code !== 'EPERM') throw error;
  }
  let owner: string;
  try {
    owner = readFileSync(lock, 'utf8');
  } catch {
    return false;
  }
  // The other process can be writing its number.
  if (owner !== '' && !isAlive(Number(owner))) rmSync(lock, { force: true });
  return false;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function pendingFiles(path: string): string[] {
  // In a folder that is not a worktree, Git would act on the main checkout.
  const root = existsSync(join(path, '.git')) ? repositoryOf(path).current : undefined;
  if (root === undefined || relative(root, path) !== '') {
    throw new Error(`${path} is the folder of Guild for the board, and it has something else. Move it away`);
  }
  return changedFiles(git(path, 'status', '--porcelain', '-z', '--no-renames', '--untracked-files=all'));
}

function changedFiles(status: string): string[] {
  return status
    .split('\0')
    .filter((line) => line !== '')
    .map((line) => line.slice(3));
}

/** Runs Git without the hooks of the project, which are for its code, and without questions. */
export function git(folder: string, ...args: string[]): string {
  try {
    return execFileSync('git', ['-c', `core.hooksPath=${join(folder, '.git', 'no-hooks')}`, ...args], {
      cwd: folder,
      encoding: 'utf8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const { stderr } = error as { stderr?: string };
    throw new Error(stderr?.trim() || (error as Error).message, { cause: error });
  }
}
