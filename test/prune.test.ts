import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prune } from '../src/prune.js';
import { commitAll, git, repository, temporaryFolder, write } from './install/project.js';

const PROFILE = `schema: 1
repos:
  - { id: shop, path: ., branch: main }
`;

let folder: string;
let shop: string;
let remote: string;
let pulls: { number: number; state: string; headRefName: string; headRefOid: string; baseRefName: string }[];
let text: string;

beforeEach(() => {
  folder = temporaryFolder();
  remote = join(folder, 'remote.git');
  git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
  shop = repository(join(folder, 'shop'));
  git(shop, 'switch', '--quiet', '--create', 'main');
  write(join(shop, '.gitignore'), '.claude/worktrees/\n');
  write(join(shop, '.guild/profile.yaml'), PROFILE);
  commitAll(shop);
  git(shop, 'remote', 'add', 'origin', remote);
  git(shop, 'push', '--quiet', '--set-upstream', 'origin', 'main');
  pulls = [];
  text = '';
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

const head = (branch: string, place = shop): string => git(place, 'rev-parse', `refs/heads/${branch}`).trim();
const branches = (place: string): string[] =>
  git(place, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').trim().split(/\r?\n/);
const worktree = (branch: string): string => join(shop, '.claude/worktrees', branch);

/** Creates a branch with one commit, pushes it and records its pull request. */
function branchWith(branch: string, state = 'MERGED', baseRefName = 'main'): void {
  git(shop, 'branch', branch, 'main');
  git(shop, 'worktree', 'add', '--quiet', worktree(branch), branch);
  commitAll(worktree(branch));
  git(shop, 'push', '--quiet', 'origin', branch);
  pulls.push({ number: pulls.length + 1, state, headRefName: branch, headRefOid: head(branch), baseRefName });
}

/** Removes the worktree and leaves only the branch, as when nobody asked for a worktree. */
function withoutWorktree(branch: string): void {
  git(shop, 'worktree', 'remove', worktree(branch));
}

function run(yes: boolean, place = shop, gh: (args: readonly string[]) => string = () => JSON.stringify(pulls)): number {
  const add = (part: string): void => {
    text += part;
  };
  return prune(place, { yes, gh, output: { out: add, err: add } });
}

describe('guild prune', () => {
  it('only lists without --yes', () => {
    branchWith('done');

    expect(run(false)).toBe(0);

    expect(text).toContain('remove  done');
    expect(text).toContain('--yes');
    expect(branches(shop)).toEqual(['done', 'main']);
    expect(branches(remote)).toEqual(['done', 'main']);
    expect(existsSync(worktree('done'))).toBe(true);
  });

  it('removes a merged branch, its worktree and its remote branch', () => {
    branchWith('done');

    expect(run(true)).toBe(0);

    expect(branches(shop)).toEqual(['main']);
    expect(branches(remote)).toEqual(['main']);
    expect(existsSync(worktree('done'))).toBe(false);
  });

  it('removes a merged branch without a worktree, whose remote branch is already gone', () => {
    branchWith('done');
    withoutWorktree('done');
    git(remote, 'branch', '-D', 'done');

    expect(run(true)).toBe(0);

    expect(branches(shop)).toEqual(['main']);
  });

  it.each([
    ['OPEN', 'open'],
    ['CLOSED', 'closed without a merge'],
  ])('keeps a branch whose pull request is %s', (state, reason) => {
    branchWith('work', state);

    expect(run(true)).toBe(0);

    expect(text).toMatch(new RegExp(`keep +work.*${reason}`));
    expect(existsSync(worktree('work'))).toBe(true);
    expect(branches(remote)).toContain('work');
  });

  it('keeps a branch without a pull request', () => {
    git(shop, 'branch', 'idea');

    run(true);

    expect(text).toMatch(/keep +idea.*no pull request/);
    expect(branches(shop)).toContain('idea');
  });

  it('keeps a branch that was merged once and has an open pull request', () => {
    branchWith('work');
    pulls.push({ ...pulls[0]!, number: 2, state: 'OPEN' });

    run(true);

    expect(branches(shop)).toContain('work');
  });

  it('keeps a branch with commits after the merge', () => {
    branchWith('done');
    commitAll(worktree('done'));

    run(true);

    expect(text).toMatch(/keep +done.*commits/);
    expect(existsSync(worktree('done'))).toBe(true);
  });

  it('keeps a worktree with changes that are not in a commit', () => {
    branchWith('done');
    write(join(worktree('done'), 'notes.md'), 'idea');

    run(true);

    expect(text).toMatch(/keep +done.*not in a commit/);
    expect(existsSync(join(worktree('done'), 'notes.md'))).toBe(true);
    expect(branches(remote)).toContain('done');
  });

  it('keeps the branch of the main checkout', () => {
    branchWith('done');
    withoutWorktree('done');
    git(shop, 'switch', '--quiet', 'done');

    expect(run(true)).toBe(0);

    expect(text).toMatch(/keep +done.*in use/);
    expect(branches(remote)).toContain('done');
  });

  it('keeps the worktree where it runs', () => {
    branchWith('done');

    expect(run(true, worktree('done'))).toBe(0);

    expect(text).toMatch(/keep +done.*in use/);
    expect(existsSync(worktree('done'))).toBe(true);
  });

  it('keeps a worktree outside of .claude/worktrees', () => {
    branchWith('done');
    withoutWorktree('done');
    const outside = join(folder, 'outside');
    git(shop, 'worktree', 'add', '--quiet', outside, 'done');

    run(true);

    expect(text).toMatch(/keep +done.*in use/);
    expect(existsSync(outside)).toBe(true);
  });

  it('keeps a branch that receives pull requests, although it was merged into another one', () => {
    branchWith('develop');
    withoutWorktree('develop');
    branchWith('work', 'OPEN', 'develop');

    run(true);

    expect(text).toMatch(/keep +develop.*receives pull requests/);
    expect(branches(shop)).toContain('develop');
    expect(branches(remote)).toContain('develop');
  });

  it('never lists the main branch of the profile', () => {
    pulls.push({ number: 1, state: 'MERGED', headRefName: 'main', headRefOid: head('main'), baseRefName: 'production' });

    run(true);

    expect(text).not.toMatch(/(remove|keep) +main/);
    expect(branches(remote)).toContain('main');
  });

  it('keeps the local branch when the remote one has moved, and ends with an error', () => {
    branchWith('done');
    const clone = join(folder, 'clone');
    git(folder, 'clone', '--quiet', '--branch', 'done', remote, clone);
    commitAll(clone);
    git(clone, 'push', '--quiet');
    branchWith('other');

    expect(run(true)).toBe(1);

    expect(text).toContain('done');
    expect(branches(remote)).toEqual(['done', 'main']);
    // One failure does not stop the others.
    expect(branches(shop)).toEqual(['done', 'main']);
  });

  it('asks GitHub for the main branch when the profile does not have the repository', () => {
    write(join(shop, '.guild/profile.yaml'), PROFILE.replace('path: .', 'path: back'));
    commitAll(shop);
    git(shop, 'push', '--quiet');
    branchWith('done');
    const gh = (args: readonly string[] = []): string =>
      args[0] === 'repo' ? '{"defaultBranchRef":{"name":"main"}}' : JSON.stringify(pulls);

    expect(run(true, shop, gh)).toBe(0);

    expect(text).not.toMatch(/(remove|keep) +main/);
    expect(branches(shop)).toEqual(['main']);
  });

  it('updates the main branch of the main checkout', () => {
    const clone = join(folder, 'clone');
    git(folder, 'clone', '--quiet', remote, clone);
    commitAll(clone);
    git(clone, 'push', '--quiet');

    expect(run(true)).toBe(0);

    expect(head('main')).toBe(head('main', clone));
  });

  it('does not merge a main branch that has its own commits', () => {
    const clone = join(folder, 'clone');
    git(folder, 'clone', '--quiet', remote, clone);
    write(join(clone, 'theirs.md'), 'a');
    commitAll(clone);
    git(clone, 'push', '--quiet');
    commitAll(shop);
    const before = head('main');

    expect(run(true)).toBe(1);

    expect(head('main')).toBe(before);
  });

  it('removes nothing when GitHub cannot be read', () => {
    branchWith('done');

    const offline = (): string => {
      throw new Error('error connecting to api.github.com');
    };

    expect(() => run(true, shop, offline)).toThrow(/api\.github\.com/);
    expect(branches(shop)).toEqual(['done', 'main']);
    expect(existsSync(worktree('done'))).toBe(true);
  });
});
