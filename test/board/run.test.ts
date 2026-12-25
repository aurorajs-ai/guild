import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backlog, runOnBoard } from '../../src/board/run.js';
import { commitAll, git, read, repository, temporaryFolder, write } from '../install/project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

const PROFILE = `schema: 1
repos:
  - { id: shop, path: ., branch: main }
`;
const CONFIG = `project_name: "shop"
default_status: "To Do"
statuses: ["To Do", "Queued", "In Progress", "Blocked", "Done"]
labels: []
date_format: "yyyy-mm-dd"
remote_operations: true
auto_commit: false
check_active_branches: false
task_prefix: "t"
backlog_directory: "backlog"
backlog_data_version: "v2.0.2"
`;

let folder: string;
let remote: string;
let ana: string;
let luis: string;

beforeEach(() => {
  folder = temporaryFolder();
  remote = join(folder, 'remote.git');
  git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
  ana = repository(join(folder, 'ana'));
  identity(ana);
  git(ana, 'switch', '--quiet', '--create', 'main');
  write(join(ana, '.gitignore'), '/.guild/board/\n');
  write(join(ana, '.guild/profile.yaml'), PROFILE);
  write(join(ana, 'backlog.config.yml'), CONFIG);
  write(join(ana, 'backlog/tasks/.gitkeep'), '');
  write(join(ana, 'app.js'), 'app\n');
  commitAll(ana);
  git(ana, 'remote', 'add', 'origin', remote);
  git(ana, 'push', '--quiet', '--set-upstream', 'origin', 'main');
  luis = join(folder, 'luis');
  git(folder, 'clone', '--quiet', remote, luis);
  identity(luis);
});

afterEach(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

/** The machine that runs the tests can have no name for its commits. */
function identity(clone: string): void {
  git(clone, 'config', 'user.name', 'Guild');
  git(clone, 'config', 'user.email', 'guild@example.com');
}

function board(clone: string, args: string[], program = backlog) {
  let out = '';
  let err = '';
  const output = { out: (text: string) => void (out += text), err: (text: string) => void (err += text) };
  const code = runOnBoard(args, clone, { output, program });
  return { code, out, err };
}

/** Runs something of another person between the command of the first one and its push. */
function during(action: () => void): typeof backlog {
  let done = false;
  return (args, place) => {
    const result = backlog(args, place);
    if (!done) {
      done = true;
      action();
    }
    return result;
  };
}

const shared = (): string[] =>
  git(remote, 'ls-tree', '-r', '-z', '--name-only', 'main', 'backlog/tasks')
    .split('\0')
    .filter((name) => name.endsWith('.md'))
    .map((name) => name.slice('backlog/tasks/'.length));
const sharedTask = (name: string): string => git(remote, 'show', `main:backlog/tasks/${name}`);
const commits = (): string[] => git(remote, 'log', '--format=%s', 'main').trim().split(/\r?\n/);

describe('guild board run', { timeout: 60_000 }, () => {
  it('shares a new task with the other clones', () => {
    const { code, out } = board(ana, ['task', 'create', 'Filter orders', '--plain']);

    expect(code).toBe(0);
    expect(out).toContain('T-1');
    expect(shared()).toEqual(['t-1 - Filter-orders.md']);
    expect(commits()[0]).toBe('chore(board): add t-1 - Filter-orders [skip ci]');
    expect(board(luis, ['task', 'list', '--plain']).out).toContain('Filter orders');
  });

  it('makes no commit when the command only reads', () => {
    board(ana, ['task', 'list', '--plain']);

    expect(commits()).toEqual(['state']);
  });

  it('accepts settings of an earlier version, which Backlog.md updates by itself', () => {
    write(join(ana, 'backlog.config.yml'), CONFIG.replace(/backlog_data_version.*\n/, ''));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');
    const program = during(() => board(luis, ['task', 'create', 'From luis']));

    expect(board(ana, ['task', 'create', 'From ana'], program).code).toBe(0);

    expect(shared().sort()).toEqual(['t-1 - From-luis.md', 't-2 - From-ana.md']);
  });

  it('does not touch the unfinished work of the developer', () => {
    git(ana, 'switch', '--quiet', '--create', 'task/t-9');
    write(join(ana, 'app.js'), 'unfinished\n');
    write(join(ana, 'staged.js'), 'staged\n');
    git(ana, 'add', 'staged.js');
    const before = git(ana, 'status', '--porcelain=v2', '--branch');

    expect(board(ana, ['task', 'create', 'Filter orders']).code).toBe(0);

    expect(git(ana, 'status', '--porcelain=v2', '--branch')).toBe(before);
    expect(read(ana, 'app.js')).toBe('unfinished\n');
    expect(git(remote, 'ls-tree', '--name-only', 'main').split(/\r?\n/)).not.toContain('staged.js');
  });

  it('does not share the commits that the developer has only in main', () => {
    write(join(ana, 'app.js'), 'not pushed\n');
    commitAll(ana);

    board(ana, ['task', 'create', 'Filter orders']);

    expect(git(remote, 'show', 'main:app.js')).toBe('app\n');
  });

  it('works from a worktree of the developer', () => {
    const worktree = join(ana, '.claude/worktrees/one');
    git(ana, 'worktree', 'add', '--quiet', '-b', 'one', worktree);

    expect(board(worktree, ['task', 'create', 'Filter orders']).code).toBe(0);

    expect(existsSync(join(ana, '.guild/board/backlog'))).toBe(true);
    expect(existsSync(join(worktree, '.guild/board'))).toBe(false);
  });

  it('gives another number to the task that is shared later', () => {
    const program = during(() => board(luis, ['task', 'create', 'From luis']));

    const { code, out } = board(ana, ['task', 'create', 'From ana', '--plain'], program);

    expect(code).toBe(0);
    expect(shared().sort()).toEqual(['t-1 - From-luis.md', 't-2 - From-ana.md']);
    // The number that was discarded is not shown to anybody.
    expect(out).toContain('T-2');
    expect(out).not.toContain('T-1');
  });

  it('does not overwrite a task that changed in the meantime', () => {
    board(ana, ['task', 'create', 'Filter orders', '-d', 'first']);
    const program = during(() => board(luis, ['task', 'edit', '1', '-d', 'from luis']));

    expect(() => board(ana, ['task', 'edit', '1', '-d', 'from ana'], program)).toThrow(
      /t-1 - Filter-orders changed/,
    );

    expect(sharedTask('t-1 - Filter-orders.md')).toContain('from luis');
    expect(sharedTask('t-1 - Filter-orders.md')).not.toContain('from ana');
  });

  it('edits a task while another person changes a different one', () => {
    board(ana, ['task', 'create', 'One']);
    board(ana, ['task', 'create', 'Two']);
    const program = during(() => board(luis, ['task', 'edit', '2', '-a', '@luis']));

    expect(board(ana, ['task', 'edit', '1', '-a', '@ana'], program).code).toBe(0);

    expect(sharedTask('t-1 - One.md')).toContain('@ana');
    expect(sharedTask('t-2 - Two.md')).toContain('@luis');
  });

  it('gives different numbers to two sessions of one machine', async () => {
    const create = (title: string): Promise<number | null> =>
      new Promise((done) => {
        const child = spawn(process.execPath, [bin, 'board', 'run', 'task', 'create', title], {
          cwd: ana,
          stdio: 'ignore',
        });
        child.on('close', done);
      });

    expect(await Promise.all([create('One'), create('Two'), create('Three')])).toEqual([0, 0, 0]);

    expect(shared().map((name) => name.slice(0, 3)).sort()).toEqual(['t-1', 't-2', 't-3']);
  });

  it('continues when the session that had the folder no longer exists', () => {
    board(ana, ['task', 'list']);
    // No process has this number: the systems use smaller ones.
    writeFileSync(join(ana, '.git/guild-board.lock'), '2147483646');

    expect(board(ana, ['task', 'create', 'Filter orders']).code).toBe(0);
  });

  it('changes nothing without a connection', () => {
    board(ana, ['task', 'create', 'One']);
    git(ana, 'remote', 'set-url', 'origin', join(folder, 'missing.git'));

    expect(() => board(ana, ['task', 'create', 'Two'])).toThrow(/origin/);

    expect(readdirSync(join(ana, '.guild/board/backlog/tasks'))).not.toContain('t-2 - Two.md');
  });

  it('changes nothing when the remote refuses the push', () => {
    board(ana, ['task', 'list']);
    const hook = join(remote, 'hooks/pre-receive');
    writeFileSync(hook, '#!/bin/sh\necho "protected branch" >&2\nexit 1\n');
    chmodSync(hook, 0o755);

    expect(() => board(ana, ['task', 'create', 'Two'])).toThrow(/without a pull request[^]*protected branch/);

    expect(shared()).toEqual([]);
    expect(readdirSync(join(ana, '.guild/board/backlog/tasks'))).toEqual(['.gitkeep']);
  });

  it('does not run the Git hooks of the project', () => {
    mkdirSync(join(ana, '.git/hooks'), { recursive: true });
    for (const name of ['pre-commit', 'commit-msg', 'pre-push', 'post-checkout']) {
      writeFileSync(join(ana, '.git/hooks', name), '#!/bin/sh\nexit 1\n');
      chmodSync(join(ana, '.git/hooks', name), 0o755);
    }

    expect(board(ana, ['task', 'create', 'Filter orders']).code).toBe(0);
  });

  it('passes spaces, quotes and several lines as they are', () => {
    const description = 'It\'s "one" & 100% of $HOME\n\n- second line';

    board(ana, ['task', 'create', 'Filter orders', '-d', description]);

    expect(sharedTask('t-1 - Filter-orders.md').replaceAll('\r\n', '\n')).toContain(description);
  });

  it('ends with the code and the message of Backlog.md, without a change', () => {
    const { code, out, err } = board(ana, ['task', 'edit', '99', '-s', 'Done']);

    expect(code).not.toBe(0);
    expect(out + err).toContain('99');
    expect(commits()).toEqual(['state']);
  });

  it('does not lose a change that somebody left in the folder', () => {
    board(ana, ['task', 'create', 'One']);
    const file = join(ana, '.guild/board/backlog/tasks/t-1 - One.md');
    write(file, `${read(file)}by hand\n`);

    expect(() => board(ana, ['task', 'create', 'Two'])).toThrow(/t-1 - One/);

    expect(read(file)).toContain('by hand');
  });

  it('never uses the main checkout as the folder of the board', () => {
    mkdirSync(join(ana, '.guild/board'));
    writeFileSync(join(ana, '.guild/board/notes.txt'), 'mine');
    write(join(ana, 'app.js'), 'unfinished\n');

    expect(() => board(ana, ['task', 'list'])).toThrow(/board/);

    expect(read(ana, 'app.js')).toBe('unfinished\n');
  });

  it('creates the folder again when somebody deleted it', () => {
    board(ana, ['task', 'create', 'One']);
    rmSync(join(ana, '.guild/board'), { recursive: true, maxRetries: 5 });

    expect(board(ana, ['task', 'list', '--plain']).out).toContain('One');
  });

  it('says that a project with several repositories has no board yet', () => {
    write(join(ana, '.guild/profile.yaml'), `${PROFILE}  - { id: back, path: back, branch: main }\n`);

    expect(() => board(ana, ['task', 'list'])).toThrow(/several repositories/);
  });

  it('says how to create the board when the main branch has none', () => {
    git(ana, 'rm', '--quiet', '-r', 'backlog', 'backlog.config.yml');
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'list'])).toThrow(/no board/);
  });

  it.each(['board', 'browser', 'init'])('does not run "%s", which is not a change of a task', (name) => {
    expect(() => board(ana, [name])).toThrow(name);
  });
});
