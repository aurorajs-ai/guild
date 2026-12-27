import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { findProject, repositoryOf } from '../profile/find.js';
import { pathInside } from '../install/installation.js';
import { parseProfile } from '../profile/parse.js';
import { CONFIG, settingsHere, supportsBoard } from './settings.js';

/** The folder of Guild that always has the main branch of the remote. */
export interface BoardFolder {
  path: string;
  /** Main branch of the project. */
  branch: string;
  /** File that a process has while it uses the folder. */
  lock: string;
  /** File that exists while the folder can have a change that is not finished. */
  busy: string;
  /** File where Git keeps the rules that belong only to this machine. */
  exclude: string;
  /** Moment when it stops waiting for the remote and for another session, in milliseconds. */
  deadline?: number;
}

const LOCK_WAIT = 60_000;
/** Git needs them to read the files of the board as in any other clone. */
export const RULES = ['.gitignore', '.gitattributes'];
/** Only for the commands that need it, so the settings of the repository stay as they are. */
const SPARSE = ['-c', 'core.sparseCheckout=true', '-c', 'core.sparseCheckoutCone=false'];

/** Finds the folder of the board of a project, from any of its checkouts. It does not create it. */
export function boardFolder(folder: string): BoardFolder {
  const { profile: file, repo } = findProject(folder);
  const profile = parseProfile(readFileSync(file, 'utf8'));
  if (repo !== undefined || !supportsBoard(profile)) {
    throw new Error('The board is not available yet in a project whose code is in other repositories');
  }
  const branch = profile.repos?.[0]?.branch;
  if (!branch) throw new Error(`The profile does not say the main branch of the repository. See ${file}`);

  const { main } = repositoryOf(folder);
  const common = git(main, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim();
  return {
    path: join(main, '.guild', 'board'),
    branch,
    lock: join(common, 'guild-board.lock'),
    busy: join(common, 'guild-board.busy'),
    exclude: join(common, 'info', 'exclude'),
  };
}

/**
 * Creates the folder when it is absent and moves it to the last commit of the remote, which it returns. From
 * here until `finish`, what is in the folder belongs to the command.
 */
export function refresh(board: BoardFolder, warn: (text: string) => void): string {
  const { path, branch, busy, exclude } = board;
  const main = join(path, '..', '..');
  if (existsSync(path)) {
    checkPlace(path);
    if (!repair(main, path)) throw new Error(`Git does not know ${path}, the folder of Guild. Move it away`);
  }
  const interrupted = existsSync(busy) && existsSync(path);
  if (existsSync(path) && !interrupted) checkFiles(path);
  // Without a connection, the folder stays as the last known version.
  const commit = fetch(main, branch, board.deadline);
  if (interrupted) putAside(board, warn);
  const exists = existsSync(path);
  if (exists) checkCommits(path, commit);
  const scope = scopeOf(main, commit);

  writeFileSync(busy, '');
  if (!exists) {
    hide(exclude, '/.guild/board/');
    // Twice, it accepts a folder that was deleted without telling Git, also while it was being created.
    git(main, 'worktree', 'add', '--quiet', '--force', '--force', '--no-checkout', '--detach', path, commit);
  }
  moveTo(path, commit, scope);
  return commit;
}

/**
 * Leaves the folder as a commit, with only the files of the board. With the code, the tests and the linters of the
 * project would also run on this copy.
 */
function moveTo(path: string, commit: string, scope: readonly string[]): void {
  const rules = join(git(path, 'rev-parse', '--absolute-git-dir').trim(), 'info', 'sparse-checkout');
  mkdirSync(dirname(rules), { recursive: true });
  writeFileSync(rules, [...RULES, ...scope].map((name) => `/${name.replace(/[\\*?[\]#! ]/g, '\\$&')}\n`).join(''));
  git(path, ...SPARSE, 'reset', '--quiet', '--hard', commit);
}

/** Leaves the folder as the remote is. If it fails, the next command creates the folder again. */
export function finish({ path, branch, busy }: BoardFolder): void {
  const commit = `refs/remotes/origin/${branch}`;
  moveTo(path, commit, scopeOf(path, commit));
  git(path, 'clean', '--quiet', '-d', '--force');
  // The rules of the project can ignore the board, and then a task that was not shared would stay.
  const files = boardFiles(path);
  if (files.length > 0) git(path, 'clean', '--quiet', '-d', '-x', '--force', '--', ...files);
  rmSync(busy, { force: true });
}

/**
 * Takes away the folder of a command that was interrupted. Its files can be of that command or of a person who
 * came later, and nobody can tell, so they are kept.
 */
function putAside({ path, busy }: BoardFolder, warn: (text: string) => void): void {
  let left: string[] | undefined;
  try {
    left = changesIn(path);
  } catch {
    // Git cannot read the folder.
  }
  const commits = left?.length === 0 && git(path, 'rev-list', '--max-count=1', 'HEAD', '--not', '--remotes');
  if (commits === '') {
    rmSync(path, { recursive: true, force: true, maxRetries: 5 });
    return;
  }
  const place = join(dirname(busy), `guild-board.interrupted-${Date.now()}`);
  renameSync(path, place);
  // Without it, Git would take the files for those of the new folder.
  rmSync(join(place, '.git'), { force: true });
  warn(`guild: a command was interrupted, and the files that it left are in ${place}\n`);
}

/** A branch of the developer can be older than the rule that Guild adds to `.gitignore`. */
export function hide(exclude: string, rule: string): void {
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  if (current.split(/\r?\n/).includes(rule)) return;
  mkdirSync(dirname(exclude), { recursive: true });
  appendFileSync(exclude, `${current === '' || current.endsWith('\n') ? '' : '\n'}${rule}\n`);
}

/** Brings the main branch of the remote and returns its commit. */
export function fetch(folder: string, branch: string, deadline?: number): string {
  const tracking = `refs/remotes/origin/${branch}`;
  try {
    runGit(folder, ['fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${branch}:${tracking}`], deadline);
  } catch (error) {
    throw new Error(`The board could not be read from origin. Git said:\n${(error as Error).message}`, {
      cause: error,
    });
  }
  return git(folder, 'rev-parse', tracking).trim();
}

/** The folder of the tasks that the settings in the root name. */
export function tasksFolderIn(settings: string): string | undefined {
  const values = parse(settings, { uniqueKeys: false }) as { backlog_directory?: unknown } | null;
  const own = values?.backlog_directory;
  if (own === undefined || own === null) return undefined;
  const inside = typeof own === 'string' && own !== '' ? pathInside(own) : undefined;
  if (inside === undefined || inside === '.') {
    throw new Error(`backlog_directory of ${CONFIG} must be a folder inside the project, and it is "${own}"`);
  }
  return inside;
}

/** Where a version has the files of the board. */
export function scopeOf(folder: string, revision: string): string[] {
  let own: string | undefined;
  try {
    own = tasksFolderIn(git(folder, 'show', `${revision}:${CONFIG}`));
  } catch (error) {
    if (/backlog_directory/.test((error as Error).message)) throw error;
    // It has no settings there, or they cannot be read.
  }
  return own === undefined ? [CONFIG, 'backlog', '.backlog'] : [CONFIG, own];
}

/** The commit or the tree of a reference, or undefined when it does not exist. */
export function revisionOf(folder: string, reference: string): string | undefined {
  try {
    return git(folder, 'rev-parse', '--verify', '--quiet', reference).trim();
  } catch {
    return undefined;
  }
}

/**
 * Git writes absolute paths in a worktree. After the clone moves they are wrong, and in a copy of the clone they
 * are those of the other one. Returns whether the folder belongs to this clone.
 */
export function repair(main: string, path: string): boolean {
  const belongs = (): boolean =>
    // Without its own data, Git would act on the checkout around the folder.
    placeOf(path, '--show-toplevel') === realpathSync.native(path) &&
    placeOf(path, '--git-common-dir') === placeOf(main, '--git-common-dir') &&
    revisionOf(path, 'HEAD') !== undefined;
  if (belongs()) return true;
  try {
    git(main, 'worktree', 'repair', path);
  } catch {
    // Git has no data of that worktree.
  }
  return belongs();
}

function placeOf(folder: string, which: string): string | undefined {
  try {
    // The same folder can have two names, such as the short ones of Windows.
    return realpathSync.native(git(folder, 'rev-parse', '--path-format=absolute', which).trim());
  } catch {
    return undefined;
  }
}

/** The files of the board that exist: the configuration and the folder of the tasks. */
export function boardFiles(path: string): string[] {
  const file = join(path, CONFIG);
  const own = existsSync(file) ? tasksFolderIn(readFileSync(file, 'utf8')) : undefined;
  if (own !== undefined && existsSync(join(path, own))) return [CONFIG, own];
  // Without that file, the folder with the settings is the board, and the other one can be code of the project.
  const place = settingsHere(path)?.file.split('/')[0];
  const names = place === undefined || place === CONFIG ? ['backlog', '.backlog'] : [place];
  return [CONFIG, ...names].filter((name) => existsSync(join(path, name)));
}

/** Runs an action while no other process of this machine uses the folder. */
export function withLock<T>({ lock, deadline }: Pick<BoardFolder, 'lock' | 'deadline'>, action: () => T): T {
  const limit = deadline ?? Date.now() + LOCK_WAIT;
  while (!take(lock)) {
    if (Date.now() > limit) {
      // After a short wait, the other session is probably alive.
      const advice = deadline === undefined ? `. If there is none, delete ${lock}` : ' at this moment';
      throw new Error(`Another session is using the board${advice}`);
    }
    // The commands of Guild do one thing at a time, so the process has nothing else to do.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  try {
    return action();
  } finally {
    if (ownerOf(lock) === process.pid) rmSync(lock, { force: true });
  }
}

function take(lock: string): boolean {
  const own = `${lock}.${process.pid}`;
  try {
    // The lock appears with its number already written, so nobody finds it empty.
    writeFileSync(own, String(process.pid));
    linkSync(own, lock);
    return true;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    // Windows reports a file that another process is deleting as one without permission.
    if (code !== 'EEXIST' && code !== 'EPERM') throw error;
  } finally {
    rmSync(own, { force: true });
  }
  const owner = ownerOf(lock);
  if (owner !== undefined && !isAlive(owner)) removeStale(lock, own);
  return false;
}

/** Two processes can find the same lock of a dead one, and only one of them can move it. */
function removeStale(lock: string, own: string): void {
  try {
    renameSync(lock, own);
  } catch {
    return;
  }
  const owner = ownerOf(own);
  try {
    // Another process took it between the reading and the move, so it goes back.
    if (owner !== undefined && isAlive(owner)) linkSync(own, lock);
  } finally {
    rmSync(own, { force: true });
  }
}

function ownerOf(lock: string): number | undefined {
  try {
    return Number(readFileSync(lock, 'utf8'));
  } catch {
    return undefined;
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** In a folder that is not a worktree, Git would act on the main checkout. */
function checkPlace(path: string): void {
  if (existsSync(join(path, '.git'))) return;
  throw new Error(`${path} is the folder of Guild for the board, and it has something else. Move it away`);
}

function checkFiles(path: string): void {
  const left = changesIn(path);
  if (left.length === 0) return;
  throw new Error(`${path} has changes that are not shared: ${left.join(', ')}. Move them away first`);
}

function changesIn(path: string): string[] {
  return git(path, ...SPARSE, 'status', '--porcelain', '-z', '--no-renames', '--untracked-files=all')
    .split('\0')
    .filter((line) => line !== '')
    .map((line) => ({ status: line.slice(0, 2), file: line.slice(3) }))
    .filter(({ status, file }) => {
      // Git always shows some files as changed because of their line endings, and nobody changed them.
      return status !== ' M' || git(path, ...SPARSE, 'diff', '--ignore-cr-at-eol', '--', `:(literal)${file}`) !== '';
    })
    .map(({ file }) => file);
}

function checkCommits(path: string, commit: string): void {
  const branch = git(path, 'branch', '--show-current').trim();
  const own = git(path, 'rev-list', '--max-count=1', 'HEAD', `^${commit}`).trim();
  if (branch === '' && own === '') return;
  throw new Error(
    `${path} has commits or a branch of somebody, and Guild would lose them. Keep what you need in another ` +
      'place and delete that folder',
  );
}

/** Zero would mean without a limit. */
export function timeLeft(deadline: number): number {
  return Math.max(1, deadline - Date.now());
}

/** Runs Git without the hooks of the project, which are for its code, and without questions. */
export function git(folder: string, ...args: [GitOptions, ...string[]] | string[]): string {
  const [first, ...others] = args;
  if (typeof first === 'object') return runGit(folder, others as string[], undefined, first);
  return runGit(folder, args as string[]);
}

export interface GitOptions {
  /** File that Git uses in place of the index of the folder. */
  index?: string;
  input?: string;
  /** With `latin1`, each letter of the answer is one byte. */
  encoding?: 'utf8' | 'latin1';
}

/** Runs Git until a moment, for the commands that wait for the remote. */
export function runGit(
  folder: string,
  args: readonly string[],
  deadline?: number,
  { index, input, encoding = 'utf8' }: GitOptions = {},
): string {
  try {
    return execFileSync('git', ['-c', `core.hooksPath=${join(folder, '.git', 'no-hooks')}`, ...args], {
      cwd: folder,
      encoding,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...(index && { GIT_INDEX_FILE: index }) },
      input,
      maxBuffer: 64 * 1024 * 1024,
      timeout: deadline === undefined ? undefined : timeLeft(deadline),
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
  } catch (error) {
    const { stderr } = error as { stderr?: string };
    throw new Error(stderr?.trim() || (error as Error).message, { cause: error });
  }
}
