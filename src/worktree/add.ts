import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { git, revisionOf } from '../board/folder.js';
import type { Output } from '../cli.js';
import { reason, runProgram } from '../github.js';
import { pathInside } from '../install/installation.js';
import { findProject, repositoryOf } from '../profile/find.js';
import { parseProfile, type Port, type Repository } from '../profile/parse.js';
import { runCommand } from '../setup/run-command.js';
import { copyLocalFiles } from './files.js';
import { worktreesOf } from './list.js';
import { gitFolder, listOf, numberOf, portsOf } from './ports.js';

/** A worktree with its local files and its ports. */
export interface Place {
  path: string;
  number: number;
  ports: Port[];
}

/**
 * Creates the worktree of a branch, or uses the one that it has, and leaves it ready to work: with the local files,
 * its ports and the preparation of the project. Returns the exit code.
 */
export async function addWorktree(folder: string, branch: string, output: Output): Promise<number> {
  const values = valuesOf(folder);
  const { path, ports } = createPlace(folder, branch, values, output);
  if (!(await prepare(path, values.worktree?.prepare, output))) {
    output.err(`guild: the worktree is not ready. It stays in ${path}, and the same command prepares it again\n`);
    return 1;
  }
  output.out(`${branch} has its worktree${ports.length > 0 ? `, with ${listOf(ports)}` : ''}:\n${path}\n`);
  return 0;
}

/** Finds or creates the worktree of a branch, with the local files and the ports, and without its preparation. */
export function createPlace(folder: string, branch: string, values: Partial<Repository>, output: Output): Place {
  const { current, main } = repositoryOf(folder);
  const path = placeOf(main, branch, values.branch);
  copyLocalFiles(main, path, current, output);
  const number = numberOf(path, values.ports ?? []);
  return { path, number, ports: portsOf(number, values.ports ?? []) };
}

/**
 * What the profile says of the repository of a folder. It is the profile of that checkout, because during the setup its
 * values are not in a commit yet. The profile can lack the repository.
 */
export function valuesOf(folder: string): Partial<Repository> {
  const { profile, repo } = findProject(folder);
  const { repos } = parseProfile(readFileSync(profile, 'utf8'));
  return repos?.find(({ id, path }) => (repo ? id === repo : path && pathInside(path) === '.')) ?? {};
}

/** Finds or creates the folder of a branch. */
function placeOf(main: string, branch: string, mainBranch: string | null | undefined): string {
  if (branch === mainBranch || branch.startsWith('-') || !isBranchName(main, branch)) {
    throw new Error(`"${branch}" cannot be the branch of a change`);
  }
  const used = worktreesOf(main).find((worktree) => worktree.branch === branch);
  if (used && used.path === resolve(main)) {
    throw new Error(`${branch} is the branch of the main checkout. Leave there the main branch and try again`);
  }
  if (used && existsSync(used.path)) return used.path;
  // Somebody deleted the folder, and Git still has its record.
  if (used) git(main, 'worktree', 'remove', '--force', used.path);

  const path = folderFor(main, branch);
  if (existsSync(path) && readdirSync(path).length > 0) {
    throw new Error(`${path} already has something else. Move it away and try again`);
  }
  if (revisionOf(main, `refs/heads/${branch}`) !== undefined) create(main, path, branch);
  else {
    const from = bring(main, branch, mainBranch);
    // A new branch does not follow the main one, so that a push without a destination cannot reach it.
    create(main, '-b', branch, from === branch ? '--track' : '--no-track', path, `refs/remotes/origin/${from}`);
  }
  return path;
}

export function folderFor(main: string, branch: string): string {
  return join(main, '.claude', 'worktrees', branch.replace(/^task\//, '').replaceAll('/', '-'));
}

/** Runs the hooks of the project, as in any other worktree. */
function create(main: string, ...args: string[]): void {
  try {
    runProgram('git', ['-c', 'core.longpaths=true', 'worktree', 'add', '--quiet', ...args], main);
  } catch (error) {
    throw new Error(`Git could not create the worktree:\n${reason(error)}`, { cause: error });
  }
}

/** Brings from the remote the branch, or the main one when the remote does not have it. Returns which one. */
function bring(main: string, branch: string, mainBranch: string | null | undefined): string {
  let from: string;
  try {
    const known = mainBranch ?? defaultBranch(main);
    const heads = headsOf(main, [known, branch]);
    from = heads.has(branch) ? branch : known;
    const head = heads.get(from);
    if (head === undefined) throw new Error(`it has no branch "${from}"`);
    fetch(main, from, head);
  } catch (error) {
    throw new Error(`origin could not be read: ${(error as Error).message}`, { cause: error });
  }
  return from;
}

function fetch(main: string, branch: string, head: string): void {
  const tracking = `refs/remotes/origin/${branch}`;
  try {
    git(main, 'fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${branch}:${tracking}`);
  } catch (error) {
    // Two processes cannot write it at the same time, and the other one brought the same commit.
    if (revisionOf(main, tracking) !== head) throw error;
  }
}

function headsOf(main: string, branches: readonly string[]): Map<string, string> {
  const heads = git(main, 'ls-remote', 'origin', ...branches.map((name) => `refs/heads/${name}`));
  return new Map(
    heads
      .split(/\r?\n/)
      .map((line) => line.split('\t'))
      .map(([head = '', name = '']) => [name.slice('refs/heads/'.length), head]),
  );
}

function defaultBranch(main: string): string {
  const name = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(git(main, 'ls-remote', '--symref', 'origin', 'HEAD'))?.[1];
  if (name === undefined) throw new Error('it does not say its main branch');
  return name;
}

function isBranchName(main: string, branch: string): boolean {
  try {
    git(main, 'check-ref-format', `refs/heads/${branch}`);
    return true;
  } catch {
    return false;
  }
}

/** Runs the preparation of the project until it ends well once. Returns whether the worktree is ready. */
async function prepare(
  path: string,
  command: NonNullable<Repository['worktree']>['prepare'],
  { out, err }: Output,
): Promise<boolean> {
  if (!command) {
    out('Nobody has said how to prepare a worktree of this repository. /guild-setup asks for it\n');
    return true;
  }
  if (!('run' in command)) return true;
  const mark = join(gitFolder(path, '--absolute-git-dir'), 'guild-prepared');
  if (existsSync(mark) && readFileSync(mark, 'utf8') === command.run) return true;

  out(`Preparing the worktree with "${command.run}"\n`);
  // A preparation can write thousands of lines, which only help when it fails.
  let text = '';
  const keep = (part: string): void => {
    text += part;
  };
  const { exitCode } = await runCommand(command.run, path, { out: keep, err: keep });
  if (exitCode !== 0) {
    err(`${text}\nguild: "${command.run}" ended with exit code ${exitCode}\n`);
    return false;
  }
  writeFileSync(mark, command.run);
  return true;
}
