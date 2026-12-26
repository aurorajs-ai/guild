import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { Output } from '../cli.js';
import { programOf } from '../package.js';
import { boardFiles, boardFolder, git, hide, ownFolder, runGit, withLock } from './folder.js';
import { messageOf, withoutHooks } from './run.js';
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
}

export interface Report {
  /** Whether the remote has everything that is in the folder. */
  shared: boolean;
  /** What a person must know about an edit that did not stay as it was. */
  notices: string[];
  /** Why it is not shared. */
  problem?: string;
}

const ATTEMPTS = 3;
const REMOTE_WAIT = 15_000;
/** The commit from which the folder was made. Only this worktree has it. */
const BASE = 'refs/worktree/guild-base';
/** Its own reference, so it never waits for the one that the commands move. */
const REMOTE = 'refs/guild/open-board';

/** Finds the folder of the open board, and creates it the first time. */
export function prepareOpenBoard(folder: string): OpenBoard {
  const { path: other, branch, exclude } = boardFolder(folder);
  const main = join(other, '..', '..');
  const common = dirname(dirname(exclude));
  const board = { path: join(main, '.guild', 'open-board'), branch, common, lock: join(common, 'guild-open-board.lock') };
  withLock(board, () => {
    const { path } = board;
    if (existsSync(path)) {
      if (!existsSync(join(path, '.git'))) {
        throw new Error(`${path} is the folder of Guild for the open board, and it has something else. Move it away`);
      }
      if (commitOf(path, BASE)) return;
      // Its creation was interrupted, so nobody has edited it.
      rmSync(path, { recursive: true, force: true, maxRetries: 5 });
    }
    const commit = fetch(main, branch);
    hide(exclude, '/.guild/open-board/');
    // Twice, it accepts a folder that was deleted without telling Git.
    git(main, 'worktree', 'add', '--quiet', '--force', '--force', '--no-checkout', '--detach', path, commit);
    checkout(path, commit, filesIn(path, commit, [CONFIG]));
    checkout(path, commit, filesIn(path, commit, scopeOf(path)));
    if (boardFiles(path).length === 0) {
      rmSync(path, { recursive: true, force: true, maxRetries: 5 });
      throw new Error('The main branch has no board. Run "guild init" and merge its files');
    }
    git(path, 'update-ref', BASE, commit);
  });
  return board;
}

/** Shares what was edited in the folder and brings what is new. It never loses a text. */
export function syncOpenBoard(board: OpenBoard): Report {
  return withLock(board, () => {
    const { path, branch } = board;
    for (let attempt = 1; ; attempt++) {
      const base = commitOf(path, BASE)!;
      const tree = snapshot(board, base);
      const ours = changes(path, base, tree, boardFiles(path)).filter((change) => !isOnlyLineEndings(path, change));
      const failed = (error: unknown): Report => ({
        shared: ours.length === 0,
        notices: [],
        problem: (error as Error).message,
      });

      let remote: string;
      try {
        remote = fetch(path, branch);
      } catch (error) {
        return failed(error);
      }
      const plan = combine(board, { base, remote, ours });
      if (plan.commit !== remote) {
        try {
          const target = `${plan.commit}:refs/heads/${branch}`;
          runGit(path, ['push', '--quiet', '--no-follow-tags', 'origin', target], Date.now() + REMOTE_WAIT);
        } catch (error) {
          let now: string;
          try {
            now = fetch(path, branch);
          } catch {
            return failed(error);
          }
          // The connection can end after the remote accepted the push.
          if (git(path, 'merge-base', plan.commit, now).trim() !== plan.commit) {
            if (now !== remote && attempt < ATTEMPTS) continue;
            return failed(error);
          }
        }
      }
      return { shared: true, notices: [...plan.notices, ...apply(board, tree, plan)] };
    }
  });
}

interface Change {
  file: string;
  mode: string;
  /** Content before and after, or undefined when the file does not exist. */
  before?: string;
  after?: string;
}

interface Plan {
  commit: string;
  notices: string[];
  /** Files of edits that met another version. */
  refused: Set<string>;
}

/** Puts the edits of the folder on the version of the remote, one task at a time. */
function combine(board: OpenBoard, { base, remote, ours }: { base: string; remote: string; ours: Change[] }): Plan {
  const { path } = board;
  const plan: Plan = { commit: remote, notices: [], refused: new Set() };
  if (ours.length === 0) return plan;

  const scope = scopeOf(path);
  const theirs = new Set(changes(path, base, remote, scope).map(({ file }) => idOf(file)));
  const inRemote = blobsIn(path, remote, scope);
  const before = new Set(filesIn(path, base, scope).map(idOf));
  const taken = new Set([...inRemote.keys(), ...ours.map(({ file }) => file)].map(idOf));

  const accepted: Change[] = [];
  for (const id of new Set(ours.map(({ file }) => idOf(file)))) {
    const group = ours.filter(({ file }) => idOf(file) === id);
    if (group.every(({ file, after }) => inRemote.get(file) === after)) continue;
    if (!theirs.has(id)) {
      accepted.push(...group);
    } else if (before.has(id) || !/\d$/.test(id)) {
      for (const { file } of group) plan.refused.add(file);
    } else {
      const next = freeId(id, taken);
      taken.add(next);
      accepted.push(...group.map((change) => renumbered(path, change, id, next)));
      plan.notices.push(`Another person had just used ${id.toUpperCase()}, so your new one is ${next.toUpperCase()}`);
    }
  }
  if (accepted.length === 0) return plan;

  const index = indexOf(board);
  git(path, { index }, 'read-tree', remote);
  const lines = accepted.map(({ file, mode, before: old, after }) =>
    after ? `${mode} ${after}\t${file}\0` : `0 ${'0'.repeat(old!.length)}\t${file}\0`,
  );
  git(path, { index, input: lines.join('') }, 'update-index', '-z', '--index-info');
  const tree = git(path, { index }, 'write-tree').trim();
  const summary = git(path, 'diff', '--name-status', '--no-renames', '-z', remote, tree);
  if (summary !== '') plan.commit = git(path, 'commit-tree', tree, '-p', remote, '-m', messageOf(summary)).trim();
  return plan;
}

/** Leaves the folder as a commit, except for what was edited after the snapshot. Returns what it had to move. */
function apply(board: OpenBoard, tree: string, { commit, refused }: Plan): string[] {
  const { path, common } = board;
  const place = join(common, 'guild-board.kept', String(Date.now()));
  const moved = new Map<string, string[]>();
  const incoming = changes(path, tree, commit, scopeOf(path));
  for (const { file, before } of incoming) {
    const current = existsSync(join(path, file)) ? git(path, 'hash-object', `--path=${file}`, '--', file).trim() : undefined;
    if (current === before && !refused.has(file)) continue;
    const kept = moved.get(idOf(file)) ?? [];
    moved.set(idOf(file), kept);
    if (current === undefined) continue;
    mkdirSync(place, { recursive: true });
    const copy = join(place, basename(file));
    renameSync(join(path, file), copy);
    kept.push(copy);
  }
  for (const { file, after } of incoming) if (!after) rmSync(join(path, file), { force: true });
  checkout(path, commit, incoming.filter(({ after }) => after).map(({ file }) => file));
  git(path, 'update-ref', BASE, commit);
  return [...moved].map(
    ([id, copies]) =>
      `Another person also changed ${basename(id)}. The board has that version` +
      (copies.length > 0 ? `, and yours is in ${copies.join(', ')}` : ''),
  );
}

/** Writes the content of the folder in Git, without a commit, and returns its tree. */
function snapshot(board: OpenBoard, base: string): string {
  const { path } = board;
  const index = indexOf(board);
  git(path, { index }, 'read-tree', base);
  git(path, { index }, 'add', '--all', '--', ...boardFiles(path));
  return git(path, { index }, 'write-tree').trim();
}

const indexOf = ({ common }: OpenBoard): string => join(common, 'guild-open-board.index');

/** Where the files of the board can be, also those that this folder does not have yet. */
function scopeOf(path: string): string[] {
  return [...new Set([CONFIG, ownFolder(path) ?? 'backlog', 'backlog', '.backlog'])];
}

function changes(path: string, from: string, to: string, scope: readonly string[]): Change[] {
  const text = git(path, 'diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', from, to, '--', ...scope);
  const parts = text.split('\0');
  const found: Change[] = [];
  for (let at = 0; at + 1 < parts.length; at += 2) {
    const [, mode, before, after] = parts[at]!.split(' ');
    const exists = (blob: string | undefined): blob is string => !/^0+$/.test(blob ?? '0');
    found.push({
      file: parts[at + 1]!,
      mode: mode!,
      ...(exists(before) && { before }),
      ...(exists(after) && { after }),
    });
  }
  return found;
}

/** Git can change the line endings of a file that nobody edited. */
function isOnlyLineEndings(path: string, { before, after }: Change): boolean {
  if (!before || !after) return false;
  return git(path, 'diff', '--ignore-cr-at-eol', before, after) === '';
}

function blobsIn(path: string, commit: string, scope: readonly string[]): Map<string, string> {
  const lines = git(path, 'ls-tree', '-r', '-z', commit, '--', ...scope).split('\0').filter(Boolean);
  return new Map(lines.map((line) => [line.slice(line.indexOf('\t') + 1), line.split(/[ \t]/)[2]!]));
}

function filesIn(path: string, commit: string, scope: readonly string[]): string[] {
  return [...blobsIn(path, commit, scope).keys()];
}

function checkout(path: string, commit: string, files: readonly string[]): void {
  if (files.length === 0) return;
  const input = files.join('\0');
  const options = ['--pathspec-from-file=-', '--pathspec-file-nul'];
  git(path, { input }, '--literal-pathspecs', 'checkout', '--quiet', commit, ...options);
}

/** The task of a file. A new title or an archive changes the path of its file, and it is the same task. */
function idOf(file: string): string {
  return /^(\S+) - .*\.md$/i.exec(basename(file))?.[1]?.toLowerCase() ?? file;
}

function freeId(id: string, taken: ReadonlySet<string>): string {
  let next = id;
  while (taken.has(next)) {
    next = next.replace(/\d+$/, (digits) => String(Number(digits) + 1).padStart(digits.length, '0'));
  }
  return next;
}

function renumbered(path: string, change: Change, id: string, next: string): Change {
  const digits = /\d+$/.exec(next)![0];
  const text = git(path, 'cat-file', 'blob', change.after!).replace(/^id:.*$/m, (line) =>
    line.replace(/\d+(?=\D*$)/, digits),
  );
  const file = `${dirname(change.file)}/${basename(change.file).replace(/^\S+/, (name) => name.slice(0, id.length).replace(/\d+$/, digits))}`;
  return { ...change, file, after: git(path, { input: text }, 'hash-object', '-w', '--stdin').trim() };
}

function fetch(folder: string, branch: string): string {
  // Without `--refmap`, it would also move the reference of the commands.
  const args = ['fetch', '--quiet', '--no-tags', '--refmap=', 'origin', `+refs/heads/${branch}:${REMOTE}`];
  try {
    runGit(folder, args, Date.now() + REMOTE_WAIT);
  } catch (error) {
    throw new Error(`The board could not be read from origin. Git said:\n${(error as Error).message}`, { cause: error });
  }
  return git(folder, 'rev-parse', REMOTE).trim();
}

function commitOf(path: string, reference: string): string | undefined {
  try {
    return git(path, 'rev-parse', '--verify', '--quiet', reference).trim();
  } catch {
    return undefined;
  }
}

export interface OpenOptions {
  web: boolean;
  output: Output;
  /** Program that shows the board, and its arguments. */
  command?: (web: boolean) => string[];
  /** Time between two looks at the folder, in milliseconds. */
  every?: number;
  /** Time between two questions to the remote when nothing changed here, in milliseconds. */
  fetchEvery?: number;
}

/** Opens the board of Backlog.md and keeps it current until it closes. Returns its exit code. */
export async function openBoard(
  folder: string,
  { web, output, command = backlogBoard, every = 2000, fetchEvery = 20_000 }: OpenOptions,
): Promise<number> {
  const board = prepareOpenBoard(folder);
  const say = (text: string): void => output.err(`guild: ${text}\n`);
  // A text in the middle of the terminal board would break it, so it waits for the end.
  const waiting: string[] = [];
  let problem: string | undefined;
  let last = 0;
  let seen = '';
  let known: string | undefined;

  const sync = (tell: (text: string) => void): Report => {
    // What is edited from here on makes the next look different.
    seen = signature(board.path);
    let report: Report;
    try {
      report = syncOpenBoard(board);
    } catch (error) {
      report = { shared: false, notices: [], problem: (error as Error).message };
    }
    last = Date.now();
    known = commitOf(board.path, `refs/remotes/origin/${board.branch}`);
    report.notices.forEach(tell);
    // The files that came from the remote are not edits.
    if (report.shared && !report.problem && signature(board.path) !== seen) seen = '';
    return report;
  };

  problem = sync(say).problem;
  if (problem) say(`The board can be old. ${problem}`);

  const [program, ...args] = command(web);
  const child = spawn(program!, args, { cwd: board.path, stdio: 'inherit', env: withoutHooks() });
  const closed = new Promise<number>((resolve, reject) => {
    child.on('error', reject);
    // A person who closes the web board with Ctrl+C has not found an error.
    child.on('exit', (code) => resolve(code ?? 0));
  });

  // The terminal sends them to both processes, and this one still has to share the last edit.
  const signals = ['SIGINT', 'SIGHUP', 'SIGTERM'] as const;
  const pass = (signal: NodeJS.Signals): void => {
    if (signal !== 'SIGINT') child.kill(signal);
  };
  for (const signal of signals) process.on(signal, pass);

  const timer = setInterval(() => {
    const quiet = Date.now() - last;
    // After a failure it does not insist at each look.
    const edited = !problem && signature(board.path) !== seen;
    const moved = !problem && commitOf(board.path, `refs/remotes/origin/${board.branch}`) !== known;
    if (!edited && !moved && quiet < fetchEvery) return;
    const before = problem;
    problem = sync((text) => (web ? say(text) : void waiting.push(text))).problem;
    if (web && problem && problem !== before) say(problem);
  }, every);

  try {
    return await closed;
  } finally {
    clearInterval(timer);
    waiting.forEach(say);
    const report = sync(say);
    if (!report.shared) {
      say(`There are edits that are not shared. The next "guild board" shares them. They are in ${board.path}\n${report.problem}`);
    }
    for (const signal of signals) process.off(signal, pass);
  }
}

function backlogBoard(web: boolean): string[] {
  return [process.execPath, programOf('backlog.md', 'backlog', 'Backlog.md'), web ? 'browser' : 'board'];
}

/** Changes when a file of the board changes, without a question to Git. */
function signature(path: string): string {
  const parts: string[] = [];
  const add = (file: string): void => {
    try {
      const stat = statSync(file);
      if (stat.isDirectory()) readdirSync(file).forEach((name) => add(join(file, name)));
      else parts.push(`${file} ${stat.mtimeMs} ${stat.size}`);
    } catch {
      // It was removed between both readings, and the next look sees it.
    }
  };
  boardFiles(path).forEach((name) => add(join(path, name)));
  return parts.sort().join('\n');
}
