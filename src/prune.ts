import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import type { Output } from './cli.js';
import { pathInside } from './install/installation.js';
import { findProject, repositoryOf } from './profile/find.js';
import { parseProfile } from './profile/parse.js';

/** Runs `gh` in a folder and returns its output. */
type GitHub = (args: readonly string[], folder: string) => string;

export interface PruneOptions {
  /** Removes what the list says; without it nothing changes. */
  yes: boolean;
  output: Output;
  gh?: GitHub;
}

interface PullRequest {
  number: number;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  /** Its branch is in a fork, although the name can be the same as here. */
  isCrossRepository: boolean;
}

interface Worktree {
  path: string;
  branch?: string;
  locked: boolean;
}

interface Branch {
  name: string;
  head: string;
  /** Every worktree where it is in use; Git allows more than one. */
  worktrees: Worktree[];
}

/** Why a branch stays, or the pull request that makes it unnecessary and the ignored files that go with it. */
type Decision = { keep: string } | { merged: number; ignored: string[] };

/**
 * Lists the local branches of a repository whose work is already merged and, with `yes`, removes them with
 * their worktrees and their remote branches. Returns the exit code.
 */
export function prune(folder: string, { yes, output, gh = runGitHub }: PruneOptions): number {
  const { current, main } = repositoryOf(folder);
  const fields = 'number,state,headRefName,headRefOid,baseRefName,isCrossRepository';
  // Everything is read before the first removal, so a failure here removes nothing.
  const pulls = JSON.parse(
    gh(['pr', 'list', '--state', 'all', '--limit', '1000', '--json', fields], main),
  ) as PullRequest[];
  // The profile can name another branch, such as `develop`, and nobody wants to lose the default one either.
  const github = defaultBranch(gh, main);
  const mainBranch = mainBranchOf(folder) ?? github;
  const decisions = branchesOf(main)
    .filter(({ name }) => name !== mainBranch && name !== github)
    .map((branch) => ({ branch, decision: decide(branch, pulls, { current, main }) }));

  for (const { branch, decision } of decisions) {
    if ('keep' in decision) {
      output.out(`keep    ${branch.name}: ${decision.keep}\n`);
      continue;
    }
    const [worktree] = branch.worktrees;
    const place = worktree ? `, with ${worktree.path}` : '';
    const ignored = decision.ignored.length > 0 ? ` and its ignored files: ${decision.ignored.join(', ')}` : '';
    output.out(`remove  ${branch.name}: pull request ${decision.merged} was merged${place}${ignored}\n`);
  }
  const merged = decisions.filter(({ decision }) => 'merged' in decision).map(({ branch }) => branch);
  if (!yes) {
    if (merged.length > 0) output.out('\nNothing was removed. To remove them, add --yes\n');
    return 0;
  }

  const steps = [
    ...merged.map((branch) => ({ name: branch.name, run: () => remove(branch, main) })),
    { name: mainBranch, run: () => updateMain(main, mainBranch, output) },
  ];
  let failed = false;
  for (const { name, run } of steps) {
    try {
      run();
    } catch (error) {
      failed = true;
      output.err(`guild: ${name}: ${reason(error)}\n`);
    }
  }
  return failed ? 1 : 0;
}

function decide(
  { name, head, worktrees }: Branch,
  pulls: readonly PullRequest[],
  { current, main }: { current: string; main: string },
): Decision {
  // A branch such as `develop` is merged into another one and continues to be used.
  if (pulls.some(({ baseRefName }) => baseRefName === name)) return { keep: 'it receives pull requests' };

  const own = pulls.filter((pull) => pull.headRefName === name && !pull.isCrossRepository);
  const open = own.find(({ state }) => state === 'OPEN');
  if (open) return { keep: `pull request ${open.number} is open` };
  const last = own.reduce<PullRequest | undefined>(
    (latest, pull) => (latest && latest.number > pull.number ? latest : pull),
    undefined,
  );
  if (!last) return { keep: 'it has no pull request' };
  if (last.state !== 'MERGED') return { keep: `pull request ${last.number} was closed without a merge` };
  if (own.filter(({ state }) => state === 'MERGED').length > 1) {
    return { keep: 'it was merged more than once, so it can be a branch that continues' };
  }
  if (last.headRefOid !== head) {
    return { keep: `it has other commits than pull request ${last.number}, which was merged` };
  }

  const merged = last.number;
  const [worktree, another] = worktrees;
  if (!worktree) return { merged, ignored: [] };
  const { path, locked } = worktree;
  // `relative` compares as the system does, and Windows accepts any case.
  if (another || relative(path, current) === '' || !isInside(join(main, '.claude', 'worktrees'), path)) {
    return { keep: `it is in use in ${worktrees.map((each) => each.path).join(' and ')}` };
  }
  if (locked) return { keep: `${path} is locked` };
  // Somebody deleted the folder, and Git still has its record.
  if (!existsSync(path)) return { merged, ignored: [] };

  // The settings of Git can hide new files, and Git removes ignored files without a warning.
  const status = git(path, 'status', '--porcelain', '-z', '--untracked-files=normal', '--ignored').split('\0');
  const changes = status.filter((line) => line !== '');
  const ignored = changes.filter((line) => line.startsWith('!! ')).map((line) => line.slice(3));
  if (ignored.length < changes.length) return { keep: `${path} has changes that are not in a commit` };
  if (hasSubmodule(path) || ignored.some((each) => hasRepository(join(path, each)))) {
    return { keep: `${path} contains another repository` };
  }
  return { merged, ignored };
}

/** Git does not remove a worktree with one. */
function hasSubmodule(worktree: string): boolean {
  return git(worktree, 'ls-files', '--stage', '-z')
    .split('\0')
    .filter((line) => line.startsWith('160000 '))
    .some((line) => existsSync(join(worktree, line.slice(line.indexOf('\t') + 1), '.git')));
}

/** A clone or another worktree can be inside, with work that Git does not see from here. */
function hasRepository(path: string): boolean {
  let entries;
  try {
    entries = readdirSync(path, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') return false;
    throw error;
  }
  if (entries.some(({ name }) => name === '.git')) return true;
  return entries.some((entry) => entry.isDirectory() && hasRepository(join(path, entry.name)));
}

function remove({ name, head, worktrees }: Branch, main: string): void {
  const [remote = ''] = git(main, 'ls-remote', 'origin', `refs/heads/${name}`).split('\t');
  // GitHub can remove the branch by itself after the merge.
  if (remote !== '' && remote !== head) throw new Error('its remote branch has other commits, so it stays');

  for (const { path } of worktrees) git(main, 'worktree', 'remove', path);
  // The local branch goes first, because Git refuses to remove one that is in use in a way that the list hides.
  git(main, 'branch', '-D', name);
  if (remote === '') return;
  try {
    git(main, 'push', `--force-with-lease=refs/heads/${name}:${head}`, 'origin', `:refs/heads/${name}`);
  } catch (error) {
    // Without it, the next run would not try the remote one again.
    git(main, 'branch', name, head);
    throw error;
  }
}

function updateMain(main: string, branch: string, { out }: Output): void {
  if (git(main, 'branch', '--show-current') !== branch) {
    out(`${branch} was not updated, because the main checkout has another branch\n`);
    return;
  }
  git(main, 'pull', '--quiet', '--ff-only', 'origin', branch);
}

/** The main branch that the profile gives to this repository. */
function mainBranchOf(folder: string): string | undefined {
  const { profile, repo } = findProject(folder);
  const { repos } = parseProfile(readFileSync(profile, 'utf8'));
  const here = repos?.find(({ id, path }) => (repo ? id === repo : path && pathInside(path) === '.'));
  return here?.branch ?? undefined;
}

/** The default branch in GitHub, which is also the main one when the profile does not have the repository. */
function defaultBranch(gh: GitHub, main: string): string {
  const { defaultBranchRef } = JSON.parse(gh(['repo', 'view', '--json', 'defaultBranchRef'], main)) as {
    defaultBranchRef: { name: string };
  };
  return defaultBranchRef.name;
}

function branchesOf(main: string): Branch[] {
  const worktrees = worktreesOf(main);
  return lines(git(main, 'for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads')).map((line) => {
    const name = line.slice(line.indexOf(' ') + 1 + 'refs/heads/'.length);
    return {
      name,
      head: line.slice(0, line.indexOf(' ')),
      worktrees: worktrees.filter(({ branch }) => branch === name),
    };
  });
}

function worktreesOf(main: string): Worktree[] {
  return git(main, 'worktree', 'list', '--porcelain')
    .split(/\r?\n\r?\n/)
    .map((block) => {
      const value = (key: string): string | undefined =>
        lines(block)
          .find((line) => line === key || line.startsWith(`${key} `))
          ?.slice(key.length + 1);
      const branch = value('branch')?.slice('refs/heads/'.length);
      return {
        path: resolve(value('worktree') ?? ''),
        locked: value('locked') !== undefined,
        ...(branch && { branch }),
      };
    });
}

function isInside(folder: string, path: string): boolean {
  const way = relative(folder, path);
  return way !== '' && !way.startsWith('..') && !isAbsolute(way);
}

const lines = (text: string): string[] => text.split(/\r?\n/).filter((line) => line !== '');

function git(folder: string, ...args: string[]): string {
  return runProgram('git', args, folder).trim();
}

function runGitHub(args: readonly string[], folder: string): string {
  try {
    return runProgram('gh', args, folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('gh is not installed, and it says which pull requests were merged', { cause: error });
    }
    throw new Error(`GitHub could not be read: ${reason(error)}`, { cause: error });
  }
}

function runProgram(program: string, args: readonly string[], folder: string): string {
  return execFileSync(program, args, {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** What a program wrote about its failure says more than the message of Node. */
function reason(error: unknown): string {
  const { stderr, message } = error as Error & { stderr?: string };
  return stderr?.trim() || message;
}
