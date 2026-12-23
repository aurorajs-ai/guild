import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findProject } from '../../src/profile/find.js';

let root: string;

beforeEach(() => {
  // Git answers with the real path, and the temporary folder of macOS is a link.
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'guild project ')));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function repository(path: string, guildFiles: Record<string, string> = {}): string {
  mkdirSync(join(path, '.guild'), { recursive: true });
  mkdirSync(join(path, 'src'));
  execFileSync('git', ['init', '--quiet'], { cwd: path });
  for (const [name, content] of Object.entries(guildFiles)) {
    writeFileSync(join(path, '.guild', name), content);
  }
  return path;
}

const PROFILE = { 'profile.yaml': 'schema: 1\n' };
const LINK = { 'link.yaml': 'repo: back\ncoordination: ..\n' };

describe('findProject', () => {
  it('finds the profile of a project with one repository from any folder', () => {
    const shop = repository(join(root, 'shop'), PROFILE);

    expect(findProject(join(shop, 'src'))).toEqual({
      root: shop,
      profile: join(shop, '.guild', 'profile.yaml'),
    });
  });

  it('follows the link of a nested repository to the coordination repository', () => {
    const shop = repository(join(root, 'shop'), PROFILE);
    const back = repository(join(shop, 'back'), LINK);

    expect(findProject(join(back, 'src'))).toEqual({
      root: shop,
      profile: join(shop, '.guild', 'profile.yaml'),
      repo: 'back',
    });
  });

  it('follows the link from a worktree of the nested repository', () => {
    const shop = repository(join(root, 'shop'), PROFILE);
    const back = repository(join(shop, 'back'), LINK);
    const git = (...args: string[]) =>
      execFileSync(
        'git',
        ['-c', 'user.name=Guild', '-c', 'user.email=guild@example.com', ...args],
        { cwd: back, stdio: 'pipe' },
      );
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'first');
    const worktree = join(back, '.claude', 'worktrees', 'task');
    git('worktree', 'add', '--quiet', worktree);

    expect(findProject(worktree)).toMatchObject({ root: shop, repo: 'back' });
  });

  it('names the expected path when the coordination repository is not cloned', () => {
    const back = repository(join(root, 'back'), {
      'link.yaml': 'repo: back\ncoordination: ../shop\n',
    });

    expect(() => findProject(back)).toThrow(join(root, 'shop', '.guild', 'profile.yaml'));
  });

  it('refuses a repository with a profile and a link, because a project has one profile', () => {
    const back = repository(join(root, 'back'), { ...PROFILE, ...LINK });

    expect(() => findProject(back)).toThrow(/profile\.yaml and link\.yaml.*one profile/);
  });

  it('refuses a link without its two values', () => {
    const back = repository(join(root, 'back'), { 'link.yaml': 'repo: back\n' });

    expect(() => findProject(back)).toThrow(/link\.yaml.*"repo" and "coordination"/);
  });

  it('says that Guild is not installed in a repository without its files', () => {
    const other = repository(join(root, 'other'));

    expect(() => findProject(other)).toThrow(`Guild is not installed in ${other}`);
  });

  it('says that the folder is not in a Git repository', () => {
    expect(() => findProject(root)).toThrow(`${root} is not in a Git repository`);
  });
});
