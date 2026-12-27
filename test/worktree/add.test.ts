import { spawn } from 'node:child_process';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addWorktree } from '../../src/worktree/add.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { profileWith, shopWith, type Values } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let shop: string;
let remote: string;
let text: string;

beforeEach(() => {
  folder = temporaryFolder();
  text = '';
});

afterEach(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

const start = (values?: Values): void => {
  ({ shop, remote } = shopWith(folder, values));
};
const place = (name: string): string => join(shop, '.claude', 'worktrees', name);
const head = (where: string, name = 'HEAD'): string => git(where, 'rev-parse', name).trim();
const branches = (): string[] =>
  git(shop, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').trim().split(/\r?\n/);

function add(branch: string, where = shop): Promise<number> {
  const write = (part: string): void => {
    text += part;
  };
  return addWorktree(where, branch, { out: write, err: write });
}

/** Another person puts a commit in a branch of the remote. */
function pushedByLuis(branch: string, file = 'theirs.md'): string {
  const luis = join(folder, 'luis');
  if (!existsSync(luis)) git(folder, 'clone', '--quiet', remote, luis);
  if (branch !== 'main') git(luis, 'switch', '--quiet', '--create', branch);
  write(join(luis, file), 'theirs\n');
  commitAll(luis);
  git(luis, 'push', '--quiet', 'origin', branch);
  return head(luis);
}

describe('the folder of guild worktree add', () => {
  beforeEach(() => start());

  it('starts a new branch from the last commit of the remote, and leaves the main checkout as it is', async () => {
    const last = pushedByLuis('main');
    write(join(shop, 'app.js'), 'unfinished\n');

    expect(await add('task/t-12')).toBe(0);

    expect(head(place('t-12'))).toBe(last);
    expect(git(place('t-12'), 'branch', '--show-current').trim()).toBe('task/t-12');
    expect(text.trimEnd().split('\n').at(-1)).toBe(place('t-12'));
    expect(git(shop, 'branch', '--show-current').trim()).toBe('main');
    expect(git(shop, 'status', '--porcelain').trim()).toBe('M app.js');
    // A push without a destination could reach the main branch.
    expect(git(shop, 'for-each-ref', '--format=%(upstream)', 'refs/heads/task').trim()).toBe('');
  });

  it('continues in the same folder, also without a connection', async () => {
    await add('task/t-12');
    write(join(place('t-12'), 'done.md'), 'done\n');
    commitAll(place('t-12'));
    const done = head(place('t-12'));
    write(join(place('t-12'), 'app.js'), 'half\n');
    renameSync(remote, `${remote}.away`);
    text = '';

    expect(await add('task/t-12')).toBe(0);

    expect(text.trimEnd().split('\n').at(-1)).toBe(place('t-12'));
    expect(head(place('t-12'))).toBe(done);
    expect(read(place('t-12'), 'app.js')).toBe('half\n');
  });

  it('uses a branch that exists here', async () => {
    git(shop, 'switch', '--quiet', '--create', 'fix/title');
    write(join(shop, 'done.md'), 'done\n');
    commitAll(shop);
    git(shop, 'switch', '--quiet', 'main');

    expect(await add('fix/title')).toBe(0);

    expect(head(place('fix-title'))).toBe(head(shop, 'fix/title'));
    expect(existsSync(join(place('fix-title'), 'done.md'))).toBe(true);
  });

  it('brings a branch that exists only in the remote, and follows it', async () => {
    const theirs = pushedByLuis('task/t-7');

    expect(await add('task/t-7')).toBe(0);

    expect(head(place('t-7'))).toBe(theirs);
    expect(git(place('t-7'), 'rev-parse', '--abbrev-ref', '@{upstream}').trim()).toBe('origin/task/t-7');
  });

  it('creates nothing when the remote cannot be reached', async () => {
    renameSync(remote, `${remote}.away`);

    await expect(add('task/t-12')).rejects.toThrow(/origin could not be read/);

    expect(existsSync(place('t-12'))).toBe(false);
    expect(branches()).toEqual(['main']);
  });

  it('asks the remote for its main branch when the profile does not have the repository', async () => {
    write(join(shop, '.guild/profile.yaml'), 'schema: 1\nrepos:\n  - { id: back, path: back, branch: other }\n');

    expect(await add('task/t-12')).toBe(0);

    expect(head(place('t-12'))).toBe(head(remote, 'main'));
  });

  it('creates it in the main checkout when it runs in another worktree', async () => {
    await add('task/t-1');

    expect(await add('task/t-2', place('t-1'))).toBe(0);

    expect(existsSync(place('t-2'))).toBe(true);
  });

  it('uses the worktree that somebody created in another place', async () => {
    const other = join(folder, 'other');
    git(shop, 'worktree', 'add', '--quiet', '-b', 'task/t-12', other);

    expect(await add('task/t-12')).toBe(0);

    expect(text.trimEnd().split('\n').at(-1)).toBe(other);
    expect(existsSync(place('t-12'))).toBe(false);
  });

  it('creates again a folder that somebody deleted by hand', async () => {
    await add('task/t-12');
    write(join(place('t-12'), 'done.md'), 'done\n');
    commitAll(place('t-12'));
    rmSync(place('t-12'), { recursive: true, force: true });

    expect(await add('task/t-12')).toBe(0);

    expect(existsSync(join(place('t-12'), 'done.md'))).toBe(true);
  });

  it('does not touch a folder that has something else', async () => {
    write(join(place('t-12'), 'mine.md'), 'mine\n');

    await expect(add('task/t-12')).rejects.toThrow(/t-12 already has something else/);

    expect(read(place('t-12'), 'mine.md')).toBe('mine\n');
    expect(branches()).toEqual(['main']);

    await add('feature/a-b');
    await expect(add('feature-a/b')).rejects.toThrow(/feature-a-b already has something else/);
  });

  it('says that the branch is the one of the main checkout', async () => {
    git(shop, 'switch', '--quiet', '--create', 'task/t-12');

    await expect(add('task/t-12')).rejects.toThrow(/task\/t-12 is the branch of the main checkout/);
  });

  it.each(['main', 'two words', 'a..b', '-b', ''])('refuses the branch "%s"', async (branch) => {
    await expect(add(branch)).rejects.toThrow(/cannot be the branch of a change/);
    expect(branches()).toEqual(['main']);
  });
});

describe('the local files of a new worktree', () => {
  beforeEach(() => {
    start();
    write(join(shop, '.worktreeinclude'), '# for the application\nlocal/\n*.local\nnotes.txt\n');
    commitAll(shop);
    git(shop, 'push', '--quiet');
  });

  it('are copied when Git ignores them, and only their paths are shown', async () => {
    write(join(shop, 'local/ñandú y más/a b.json'), 'secret-1');
    write(join(shop, 'app.local'), 'secret-2');
    write(join(shop, 'notes.txt'), 'secret-3');
    write(join(shop, 'prepared.txt'), 'not in the list');

    expect(await add('task/t-12')).toBe(0);

    expect(read(place('t-12'), 'local/ñandú y más/a b.json')).toBe('secret-1');
    expect(read(place('t-12'), 'app.local')).toBe('secret-2');
    expect(existsSync(join(place('t-12'), 'notes.txt'))).toBe(false);
    expect(existsSync(join(place('t-12'), 'prepared.txt'))).toBe(false);
    expect(text).toContain('copied  local/ñandú y más/a b.json\n');
    expect(text).toMatch(/not copied {2}notes\.txt: .*Git does not ignore it/);
    expect(text).not.toContain('secret');
    expect(git(place('t-12'), 'status', '--porcelain')).toBe('');
  });

  it('are never replaced, and those that are missing arrive later', async () => {
    write(join(shop, 'app.local'), 'first');
    await add('task/t-12');
    write(join(place('t-12'), 'app.local'), 'mine');
    write(join(shop, 'new.local'), 'new');

    await add('task/t-12');

    expect(read(place('t-12'), 'app.local')).toBe('mine');
    expect(read(place('t-12'), 'new.local')).toBe('new');
  });

  it('are not copied to an old branch that does not ignore them', async () => {
    git(shop, 'switch', '--quiet', '--create', 'old');
    write(join(shop, '.gitignore'), '/.claude/worktrees/\n');
    commitAll(shop);
    git(shop, 'switch', '--quiet', 'main');
    write(join(shop, 'app.local'), 'secret');

    await add('old');

    expect(existsSync(join(place('old'), 'app.local'))).toBe(false);
    expect(text).toContain('not copied  app.local');
  });

  it('come from the list of the checkout where the command runs, although it is not in a commit', async () => {
    write(join(shop, '.worktreeinclude'), 'prepared.txt\n');
    write(join(shop, 'prepared.txt'), 'yes');
    write(join(shop, 'app.local'), 'no');

    await add('task/t-12');

    expect(existsSync(join(place('t-12'), 'prepared.txt'))).toBe(true);
    expect(existsSync(join(place('t-12'), 'app.local'))).toBe(false);
  });
});

describe('the preparation of a worktree', () => {
  /** A project whose preparation counts how many times it ran, and fails while `broken.local` exists. */
  function withPreparation(): void {
    start({ prepare: '{ run: node prepare.cjs }' });
    write(
      join(shop, 'prepare.cjs'),
      `const fs = require('node:fs');
console.log('installing the packages');
if (fs.existsSync('broken.local')) { console.error('no space left'); process.exit(3); }
fs.appendFileSync('prepared.txt', 'x');
`,
    );
    commitAll(shop);
    git(shop, 'push', '--quiet');
  }

  it('runs once in the worktree, without its output', async () => {
    withPreparation();

    expect(await add('task/t-12')).toBe(0);
    expect(await add('task/t-12')).toBe(0);

    expect(read(place('t-12'), 'prepared.txt')).toBe('x');
    expect(existsSync(join(shop, 'prepared.txt'))).toBe(false);
    expect(text).toContain('node prepare.cjs');
    expect(text).not.toContain('installing the packages');
  });

  it('shows its output when it fails, keeps the worktree and runs again the next time', async () => {
    withPreparation();
    write(join(shop, '.worktreeinclude'), 'broken.local\n');
    write(join(shop, 'broken.local'), '');

    expect(await add('task/t-12')).toBe(1);

    expect(text).toContain('installing the packages');
    expect(text).toContain('no space left');
    expect(text).toContain('exit code 3');
    expect(existsSync(place('t-12'))).toBe(true);

    rmSync(join(shop, 'broken.local'));
    rmSync(join(place('t-12'), 'broken.local'));
    expect(await add('task/t-12')).toBe(0);
    expect(read(place('t-12'), 'prepared.txt')).toBe('x');
  });

  it('runs nothing when it does not apply', async () => {
    start({ prepare: '{ notApplicable: Nothing to install }', ports: '[]' });

    expect(await add('task/t-12')).toBe(0);

    expect(text).not.toContain('guild-setup');
  });

  it('says that nobody has answered how to prepare it', async () => {
    start();

    expect(await add('task/t-12')).toBe(0);

    expect(text).toContain('/guild-setup');
  });
});

describe('the ports of a worktree', () => {
  const TWO = '[{ name: WEB_PORT, port: 3000 }, { name: API_PORT, port: 3001 }]';
  const portsIn = (output: string): number[] =>
    [...output.matchAll(/(?:WEB|API)_PORT (\d+)/g)].map(([, port]) => Number(port));
  const portsOf = async (branch: string): Promise<number[]> => {
    text = '';
    expect(await add(branch)).toBe(0);
    return portsIn(text);
  };

  it('are different in the main checkout and in three worktrees, also when they are consecutive', async () => {
    start({ ports: TWO });

    const all = [3000, 3001];
    for (const branch of ['task/t-1', 'task/t-2', 'task/t-3']) all.push(...(await portsOf(branch)));

    expect(all).toHaveLength(8);
    expect(new Set(all).size).toBe(8);
  });

  it('stay until the worktree is removed, and then another one can have them', async () => {
    start({ ports: TWO });
    const first = await portsOf('task/t-1');
    const second = await portsOf('task/t-2');

    expect(await portsOf('task/t-1')).toEqual(first);

    git(shop, 'worktree', 'remove', '--force', place('t-1'));
    expect(await portsOf('task/t-3')).toEqual(first);
    expect(await portsOf('task/t-2')).toEqual(second);
  });

  it('are different when four worktrees are created at the same time', async () => {
    start({ ports: TWO });
    pushedByLuis('main');
    const create = (branch: string): Promise<{ code: number | null; output: string }> =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [bin, 'worktree', 'add', branch], { cwd: shop });
        let output = '';
        for (const stream of [child.stdout, child.stderr]) {
          stream.setEncoding('utf8').on('data', (part: string) => {
            output += part;
          });
        }
        child.on('close', (code) => resolve({ code, output }));
      });

    const results = await Promise.all(['task/t-1', 'task/t-2', 'task/t-3', 'task/t-4'].map(create));

    expect(results.map(({ code, output }) => (code === 0 ? 0 : output))).toEqual([0, 0, 0, 0]);
    const all = results.flatMap(({ output }) => portsIn(output));
    expect(all).toHaveLength(8);
    expect(new Set(all).size).toBe(8);
  });

  it('come from the profile of the checkout where the command runs, although it is not in a commit', async () => {
    start();
    write(join(shop, '.guild/profile.yaml'), profileWith({ ports: '[{ name: WEB_PORT, port: 4200 }]' }));

    expect(await portsOf('task/t-1')).toEqual([4201]);
  });

  it('say when there is no number left', async () => {
    start({ ports: '[{ name: WEB_PORT, port: 65535 }]' });

    await expect(add('task/t-1')).rejects.toThrow(/WEB_PORT/);
  });
});
