import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { changedFiles, combine, idOf, type Entry, type Version } from './combine.js';
import { withLock } from '../lock.js';
import { boardFiles, boardFolder, git, hide, repair, revisionOf, RULES, runGit, scopeOf } from './folder.js';
import { followRemote } from '../main-checkout.js';
import { refusePrograms } from './programs.js';
import { messageOf } from './run.js';
import { CONFIG } from './settings.js';

/**
 * The folder that a person edits while the board is open. It is not the one of the commands, which leave theirs
 * as the remote is and would delete an edit. It has only the files of the board.
 */
export interface OpenBoard {
  path: string;
  branch: string;
  lock: string;
  /** Folder of Git for all the worktrees. */
  common: string;
  /** What a person must know about the folder that was there before. */
  notice?: string;
}

export interface Report {
  /** Whether the remote has everything that is in the folder. */
  shared: boolean;
  /** What a person must know about an edit that did not stay as it was. */
  notices: string[];
  /** Why it is not shared. */
  problem?: string;
}

/** Moments of a synchronization, for the tests of what happens in the middle of it. */
export interface Moments {
  fetched?: () => void;
  pushed?: () => void;
}

/** What remains to do in the folder after the team has the edits. */
interface Pending {
  commit: string;
  /** Tree of the folder when its edits were read. */
  tree: string;
  /** Files that differ from the base only in their line endings. */
  same: string[];
  refused: string[];
  notices: string[];
}

const ATTEMPTS = 3;
const REMOTE_WAIT = 15_000;
const FIRST_WAIT = 300_000;
/**
 * Tree with the files that the folder received. What is not in it was never here, so nobody removed it. It belongs
 * to the worktree, because a clone without a main checkout can have several of these folders.
 */
const BASE = 'refs/worktree/guild-base';
/** Its own reference, so it never waits for the one that the commands move. */
const REMOTE = 'refs/guild/open-board';

/** Finds the folder of the open board, and creates it the first time. */
export function prepareOpenBoard(folder: string): OpenBoard {
  const { path: other, branch, exclude } = boardFolder(folder);
  const main = join(other, '..', '..');
  const common = dirname(dirname(exclude));
  const board: OpenBoard = {
    path: join(main, '.guild', 'open-board'),
    branch,
    common,
    lock: join(common, 'guild-open-board.lock'),
  };
  withOwnLock(board, () => {
    const { path } = board;
    if (existsSync(path)) {
      if (!existsSync(join(path, '.git'))) {
        throw new Error(`${path} is the folder of Guild for the open board, and it has something else. Move it away`);
      }
      if (repair(main, path) && revisionOf(path, BASE) && editedFiles(board).length > 0) return;
      const notice = putAside(board);
      if (notice) board.notice = notice;
    }
    // A slow remote can need more time the first time.
    const commit = fetch(main, branch, FIRST_WAIT);
    refusePrograms(main, commit);
    const tree = boardTree(board, main, commit);
    if (![...versionOf(main, tree).keys()].some((file) => !RULES.includes(file))) {
      throw new Error('The main branch has no board. Run "guild init" and merge its files');
    }
    hide(join(common, 'info', 'exclude'), '/.guild/open-board/');
    // Twice, it accepts a folder that was deleted without telling Git.
    git(main, 'worktree', 'add', '--quiet', '--force', '--force', '--no-checkout', '--detach', path, commit);
    // An old one would make the files that are not here yet look like removed ones.
    git(path, 'update-ref', '-d', BASE);
    checkout(board, tree, [...versionOf(path, tree).keys()]);
    rmSync(pendingFile(board), { force: true });
    git(path, 'update-ref', BASE, tree);
  });
  return board;
}

/** Shares what was edited in the folder and brings what is new. It never loses a text. */
export function syncOpenBoard(board: OpenBoard, moments: Moments = {}): Report {
  return withOwnLock(board, () => {
    const { path, branch } = board;
    const notices: string[] = [];
    // Another board of this clone can have put the folder aside.
    if (!revisionOf(path, BASE) || editedFiles(board).length === 0) {
      return { shared: false, notices, problem: `${path} is not complete. Close the board and open it again` };
    }
    rmSync(join(ownGit(board), `${BASE}.lock`), { force: true });
    for (let attempt = 1; ; attempt++) {
      const { base, ours, tree, same } = look(board);
      const failed = (error: unknown): Report => ({
        shared: changedFiles(base, ours).length === 0,
        notices,
        problem: (error as Error).message,
      });

      let remote: string;
      try {
        remote = fetch(path, branch);
        refusePrograms(path, remote);
      } catch (error) {
        return failed(error);
      }
      moments.fetched?.();

      const before = readPending(board);
      if (before && contains(path, remote, before.commit)) {
        // The last time, the team received the edits and this folder did not.
        notices.push(...finish(board, before));
        continue;
      }

      const theirTree = boardTree(board, path, remote);
      const scope = scopeOf(path, remote);
      const { accepted, refused, renumbered } = combine(base, ours, versionOf(path, theirTree), {
        read: (blob) => git(path, 'cat-file', 'blob', blob),
        write: (text) => git(path, { input: text }, 'hash-object', '-w', '--stdin').trim(),
        isInside: (file) => scope.some((name) => file === name || file.startsWith(`${name}/`)),
      });
      const pending: Pending = {
        commit: commitOn(board, remote, accepted),
        tree,
        same,
        refused,
        notices: [...renumbered].map(
          ([id, next]) =>
            `Another person had just used ${id.toUpperCase()}, so your new one is ${next.toUpperCase()}`,
        ),
      };
      writeFileSync(pendingFile(board), JSON.stringify(pending));

      if (pending.commit !== remote) {
        try {
          const target = `${pending.commit}:refs/heads/${branch}`;
          runGit(path, ['push', '--quiet', '--no-follow-tags', 'origin', target], Date.now() + REMOTE_WAIT);
        } catch (error) {
          let now: string;
          try {
            now = fetch(path, branch);
          } catch {
            return failed(error);
          }
          // The connection can end after the remote accepted the push.
          if (!contains(path, now, pending.commit)) {
            if (now !== remote && attempt < ATTEMPTS) continue;
            return failed(error);
          }
        }
        moments.pushed?.();
      }
      notices.push(...finish(board, pending));
      // The board already has everything, so a main checkout that stays is not a problem of the board.
      const main = join(path, '..', '..');
      showRemote(main, branch, pending.commit);
      followRemote(main, branch, pending.commit);
      return { shared: true, notices };
    }
  });
}

/** Only the open board uses this reference, so a lock that is there is of a Git that was interrupted. */
function withOwnLock<T>(board: OpenBoard, action: () => T): T {
  return withLock(board, () => {
    rmSync(join(board.common, `${REMOTE}.lock`), { force: true });
    return action();
  });
}

interface Look {
  /** What the folder received, and what it has now. */
  base: Version;
  ours: Version;
  /** Tree of the folder. */
  tree: string;
  same: string[];
}

/** Reads the folder, without a commit. */
function look(board: OpenBoard): Look {
  const { path } = board;
  const base = versionOf(path, BASE);
  const tree = withIndex(board, (index) => {
    git(path, { index }, 'read-tree', BASE);
    git(path, { index }, 'add', '--all', '--', ...editedFiles(board));
    return git(path, { index }, 'write-tree').trim();
  });
  const ours = new Map(versionOf(path, tree));
  const same = changedFiles(base, ours).filter((file) => {
    const [old, own] = [base.get(file), ours.get(file)];
    if (!old || !own) return false;
    const args = ['--no-ext-diff', '--no-textconv', '--ignore-cr-at-eol'];
    return git(path, 'diff', ...args, old.blob, own.blob) === '';
  });
  // Git can change the line endings of a file that nobody edited.
  for (const file of same) ours.set(file, base.get(file)!);
  return { base, ours, tree, same };
}

/** Makes a commit with the edits on the one of the remote, or returns that one when nothing changes. */
function commitOn(board: OpenBoard, remote: string, accepted: ReadonlyMap<string, Entry | undefined>): string {
  const { path } = board;
  if (accepted.size === 0) return remote;
  const tree = withIndex(board, (index) => {
    git(path, { index }, 'read-tree', remote);
    writeEntries(path, index, accepted);
    return git(path, { index }, 'write-tree').trim();
  });
  const summary = git(path, 'diff', '--no-ext-diff', '--name-status', '--no-renames', '-z', remote, tree);
  if (summary === '') return remote;
  return git(path, 'commit-tree', tree, '-p', remote, '-m', messageOf(summary)).trim();
}

/**
 * Leaves the folder as a commit. A text that is not in it, because it was refused or written after the folder was
 * read, is copied first. If it stops in the middle, it can run again.
 */
function finish(board: OpenBoard, pending: Pending): string[] {
  const { path, common } = board;
  const { commit, tree, refused, notices } = pending;
  const target = boardTree(board, path, commit);
  const next = versionOf(path, target);
  const base = versionOf(path, BASE);
  const read = versionOf(path, tree);
  const now = versionOf(path, look(board).tree);
  // A file system can keep the old name when only the case changes.
  const lower = new Map([...read].map(([file, entry]) => [file.toLowerCase(), entry.blob]));

  const incoming = changedFiles(read, next).filter(
    (file) => !(pending.same.includes(file) && next.get(file)?.blob === base.get(file)?.blob),
  );
  const place = join(common, 'guild-board.kept', String(Date.now()));
  const moved = new Map<string, string[]>();
  const keep = (file: string): void => {
    const copy = join(place, file);
    mkdirSync(dirname(copy), { recursive: true });
    cpSync(join(path, file), copy);
    moved.set(idOf(file), [...(moved.get(idOf(file)) ?? []), copy]);
  };
  const appeared = [...now.keys()].filter((file) => !read.has(file) && !next.has(file));
  const replaced: string[] = [];
  for (const file of incoming) {
    const own = now.get(file)?.blob;
    if (own === undefined && read.has(file)) {
      // It has a new title since the folder was read. If it stayed, it would look like another task.
      const others = appeared.filter((other) => idOf(other) === idOf(file) && !replaced.includes(other));
      others.forEach(keep);
      replaced.push(...others);
      if (others.length > 0) continue;
    }
    if (own === next.get(file)?.blob) continue;
    const isRefused = refused.includes(file);
    if (!isRefused && (own ?? '') === (read.get(file)?.blob ?? (own && lower.get(file.toLowerCase())) ?? '')) continue;
    if (own === undefined) moved.set(idOf(file), moved.get(idOf(file)) ?? []);
    else keep(file);
  }
  const inNext = new Set([...next.keys()].map(idOf));
  for (const [id, copies] of moved) {
    if (copies.length > 0 && !inNext.has(id)) {
      notices.push(`The team changed, moved or removed ${id}, so yours was not shared. It is in ${copies.join(', ')}`);
      continue;
    }
    const yours = copies.length > 0 ? `, and yours is in ${copies.join(', ')}` : '';
    notices.push(`Another person also changed ${id}. The board has that version${yours}`);
  }
  // If the next lines fail, the notices are not lost.
  if (moved.size > 0) writeFileSync(pendingFile(board), JSON.stringify(pending));

  for (const file of [...incoming, ...replaced]) if (!next.has(file)) rmSync(join(path, file), { force: true });
  checkout(board, target, incoming.filter((file) => next.has(file)));
  git(path, 'update-ref', BASE, target);
  rmSync(pendingFile(board), { force: true });
  return notices;
}

/** Folder where Git has the data of this worktree. */
const ownGit = ({ path }: OpenBoard): string => git(path, 'rev-parse', '--absolute-git-dir').trim();
const pendingFile = (board: OpenBoard): string => join(ownGit(board), 'guild-open-board.json');

function readPending(board: OpenBoard): Pending | undefined {
  try {
    return JSON.parse(readFileSync(pendingFile(board), 'utf8')) as Pending;
  } catch {
    // It is absent, or its writing was interrupted, which happens before the push.
    return undefined;
  }
}

/** Files of the board in the folder, also when a person or the team left settings that cannot be read. */
export function editedFiles({ path }: OpenBoard): string[] {
  try {
    return boardFiles(path);
  } catch {
    return [CONFIG, ...scopeOf(path, BASE)].filter((file, at, all) => all.indexOf(file) === at && existsSync(join(path, file)));
  }
}

/** Nobody knows from which version it comes, so its texts are kept and not shared. */
function putAside({ path, common }: OpenBoard): string | undefined {
  if (readdirSync(path).every((name) => name === '.git')) {
    rmSync(path, { recursive: true, force: true, maxRetries: 5 });
    return undefined;
  }
  const place = join(common, 'guild-board.kept', String(Date.now()));
  mkdirSync(dirname(place), { recursive: true });
  renameSync(path, place);
  // Without it, Git would take the files for those of the new folder.
  rmSync(join(place, '.git'), { force: true });
  return `The folder of the open board was not complete. If it had something that was not shared, it is in ${place}`;
}

/** Makes a tree with only the files of the board of a commit. */
function boardTree(board: OpenBoard, folder: string, commit: string): string {
  const entries = versionOf(folder, commit, [...RULES, ...scopeOf(folder, commit)]);
  return withIndex(board, (index) => {
    git(folder, { index }, 'read-tree', '--empty');
    writeEntries(folder, index, entries);
    return git(folder, { index }, 'write-tree').trim();
  });
}

function versionOf(folder: string, revision: string, scope: readonly string[] = []): Version {
  const lines = git(folder, '--literal-pathspecs', 'ls-tree', '-r', '-z', '--full-tree', revision, '--', ...scope);
  return new Map(
    lines
      .split('\0')
      .filter(Boolean)
      .map((line) => {
        const [mode, , blob] = line.split(/[ \t]/);
        return [line.slice(line.indexOf('\t') + 1), { mode: mode!, blob: blob! }];
      }),
  );
}

function writeEntries(folder: string, index: string, entries: ReadonlyMap<string, Entry | undefined>): void {
  const nothing = '0'.repeat(git(folder, 'rev-parse', 'HEAD').trim().length);
  const lines = [...entries].map(([file, entry]) => `${entry?.mode ?? '0'} ${entry?.blob ?? nothing}\t${file}\0`);
  git(folder, { index, input: lines.join('') }, 'update-index', '-z', '--index-info');
}

/** Uses an index that is not the one of the folder. The lock of Guild protects it. */
function withIndex<T>({ common }: Pick<OpenBoard, 'common'>, action: (index: string) => T): T {
  const index = join(common, 'guild-open-board.index');
  // An interrupted Git leaves it, and then every command would fail.
  rmSync(`${index}.lock`, { force: true });
  return action(index);
}

function checkout(board: OpenBoard, tree: string, files: readonly string[]): void {
  if (files.length === 0) return;
  withIndex(board, (index) => {
    const options = ['--pathspec-from-file=-', '--pathspec-file-nul'];
    git(board.path, { index, input: files.join('\0') }, '--literal-pathspecs', 'checkout', '--quiet', tree, ...options);
  });
}

function contains(folder: string, commit: string, other: string): boolean {
  try {
    return git(folder, 'merge-base', other, commit).trim() === other;
  } catch {
    return false;
  }
}

/** Without it, Git would say that the main checkout has commits that the remote does not have. */
function showRemote(main: string, branch: string, commit: string): void {
  const tracking = `refs/remotes/origin/${branch}`;
  const known = revisionOf(main, tracking);
  if (known === undefined || !contains(main, commit, known)) return;
  try {
    git(main, 'update-ref', tracking, commit, known);
  } catch {
    // A command has just moved it.
  }
}

function fetch(folder: string, branch: string, wait = REMOTE_WAIT): string {
  // Without `--refmap`, it would also move the reference of the commands.
  const args = ['fetch', '--quiet', '--no-tags', '--refmap=', 'origin', `+refs/heads/${branch}:${REMOTE}`];
  try {
    runGit(folder, args, Date.now() + wait);
  } catch (error) {
    throw new Error(`The board could not be read from origin. Git said:\n${(error as Error).message}`, { cause: error });
  }
  return git(folder, 'rev-parse', REMOTE).trim();
}
