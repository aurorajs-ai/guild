import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runOnBoard } from '../../src/board/run.js';
import { boardForSession, startTask, syncTasks } from '../../src/board/state.js';
import { sessionContext } from '../../src/session-context.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { boardProject, PROFILE } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let remote: string;
let ana: string;
let luis: string;
let text: string;
let pulls: { headRefName: string; baseRefName: string; state: string; mergedAt: string | null; url: string }[];
let asked: number;

beforeEach(() => {
  folder = temporaryFolder();
  ({ remote, ana, luis } = boardProject(folder));
  text = '';
  pulls = [];
  asked = 0;
});

afterEach(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

const add = (part: string): void => void (text += part);
const output = { out: add, err: add };
const board = (...args: string[]): void => {
  const code = runOnBoard(args, ana, { output: { out: () => {}, err: () => {} } });
  if (code !== 0) throw new Error(`failed: ${args.join(' ')}`);
};
const task = (name: string): string => {
  const files = git(remote, 'ls-tree', '-r', '-z', '--name-only', 'main', 'backlog/tasks').split('\0');
  return git(remote, 'show', `main:${files.find((file) => file.includes(`/${name} `))}`);
};
const start = (name: string, id = 'ana', take = false, clone = ana): void =>
  startTask(name, clone, { developer: { id, known: true }, take, output });

const LATER = '2999-01-01T00:00:00Z';
const PULL = { headRefName: 'task/t-1', baseRefName: 'main', state: 'MERGED', mergedAt: LATER, url: 'https://x/pull/3' };
const gh = (): string => {
  asked += 1;
  return JSON.stringify(pulls);
};
const sync = (clone = ana): void => syncTasks(clone, { output, gh });

describe('guild board start', { timeout: 60_000 }, () => {
  it.each(['T-1', 't-1', '1'])('starts a prepared task named %s', (name) => {
    board('task', 'create', 'Filter orders');

    start(name);

    expect(task('t-1')).toMatch(/status: In Progress/);
    expect(task('t-1')).toContain('@ana');
    expect(text).toContain('T-1');
    expect(text).toContain('task/t-1');
  });

  it('refuses a task with an open question, and shows where it is', () => {
    board('task', 'create', 'Filter orders', '-l', 'open-questions');

    expect(() => start('1')).toThrow(/open functional question[^]*t-1 - Filter-orders\.md/);

    expect(task('t-1')).toContain('status: To Do');
  });

  it('refuses a finished task', () => {
    board('task', 'create', 'Filter orders', '-s', 'Done');

    expect(() => start('1')).toThrow(/finished/);
  });

  it('takes the task of another person only with a confirmation', () => {
    board('task', 'create', 'Filter orders', '-a', '@luis');

    expect(() => start('1')).toThrow(/@luis.*--take/);
    expect(task('t-1')).toContain('status: To Do');

    start('1', 'ana', true);

    expect(task('t-1')).toContain('@ana');
    expect(task('t-1')).not.toContain('@luis');
    expect(task('t-1')).toContain('status: In Progress');
  });

  it('changes nothing in a task that the same person already has in progress', () => {
    board('task', 'create', 'Filter orders');
    start('1');
    const before = git(remote, 'rev-parse', 'main');

    start('1');

    expect(git(remote, 'rev-parse', 'main')).toBe(before);
  });

  it.each(['To Do', 'Blocked'])('starts a task in %s that is already of the developer', (status) => {
    board('task', 'create', 'Filter orders', '-a', '@ana', '-s', status);

    start('1');

    expect(task('t-1')).toContain('status: In Progress');
  });

  it('does not take a number that only ends like another one', () => {
    board('task', 'create', 'One');

    expect(() => start('11')).toThrow(/no task 11/i);
  });

  it('needs to know who works in the clone', () => {
    board('task', 'create', 'Filter orders');

    const { status, stderr } = spawnSync(process.execPath, [bin, 'board', 'start', '1'], { cwd: ana, encoding: 'utf8' });

    expect(status).toBe(1);
    expect(stderr).toContain('guild identity');
  });
});

describe('guild board sync', { timeout: 60_000 }, () => {
  it('ends the tasks whose pull request was merged, in one change', () => {
    board('task', 'create', 'One', '--ac', 'works');
    board('task', 'create', 'Two');
    start('1');
    start('2');
    pulls = [PULL, { ...PULL, headRefName: 'task/T-2', url: 'https://x/pull/4' }];
    const before = Number(git(remote, 'rev-list', '--count', 'main'));

    sync(luis);

    expect(task('t-1')).toContain('status: Done');
    expect(task('t-1')).toContain('https://x/pull/3');
    expect(task('t-2')).toContain('status: Done');
    expect(text).toContain('T-1');
    expect(Number(git(remote, 'rev-list', '--count', 'main'))).toBe(before + 1);
  });

  it('ends a blocked task that was merged', () => {
    board('task', 'create', 'One');
    start('1');
    board('task', 'edit', '1', '-s', 'Blocked');
    pulls = [PULL];

    sync();

    expect(task('t-1')).toContain('status: Done');
  });

  it.each([
    ['is open', { state: 'OPEN', mergedAt: null }],
    ['was closed without a merge', { state: 'CLOSED', mergedAt: null }],
    ['was merged before the last start', { mergedAt: '2020-01-01T00:00:00Z' }],
    ['was merged to another branch', { baseRefName: 'develop' }],
    ['is of another task', { headRefName: 'task/t-11' }],
  ])('leaves a task whose pull request %s', (_, change) => {
    board('task', 'create', 'One');
    start('1');
    pulls = [{ ...PULL, ...change }];

    sync();

    expect(task('t-1')).toContain('status: In Progress');
  });

  it('waits for another pull request of the same task that is still open', () => {
    board('task', 'create', 'One');
    start('1');
    pulls = [{ ...PULL, state: 'OPEN', mergedAt: null }, PULL];

    sync();

    expect(task('t-1')).toContain('status: In Progress');
  });

  it('does not ask GitHub when no task is in progress', () => {
    board('task', 'create', 'One');

    sync();

    expect(asked).toBe(0);
  });

  it('changes nothing when GitHub cannot be read', () => {
    board('task', 'create', 'One');
    start('1');

    expect(() =>
      syncTasks(ana, {
        output,
        gh: () => {
          throw new Error('GitHub could not be read');
        },
      }),
    ).toThrow(/GitHub could not be read/);

    expect(task('t-1')).toContain('status: In Progress');
  });
});

describe('the board at session start', { timeout: 60_000 }, () => {
  const session = (clone = ana, timeout = 20_000) =>
    boardForSession(clone, { developer: { id: 'ana', known: true }, gh, timeout });

  it('gives the folder of the tasks and those that the developer has in progress', () => {
    board('task', 'create', 'Mine');
    board('task', 'create', 'Of another person');
    start('1');
    start('2', 'luis', false, luis);

    expect(session()).toEqual({
      tasks: join(ana, '.guild/board/backlog/tasks'),
      inProgress: [{ id: 'T-1', title: 'Mine' }],
    });
  });

  it('brings the changes of the others and ends what was merged', () => {
    board('task', 'create', 'One');
    start('1');
    pulls = [PULL];

    expect(session(luis)).toMatchObject({ inProgress: [] });

    expect(read(luis, '.guild/board/backlog/tasks/t-1 - One.md')).toContain('status: Done');
  });

  it('gives the last known version when the remote cannot be reached', () => {
    board('task', 'create', 'One');
    start('1');
    git(ana, 'remote', 'set-url', 'origin', join(folder, 'missing.git'));

    const result = session();

    expect(result?.inProgress).toEqual([{ id: 'T-1', title: 'One' }]);
    expect(result?.old).toContain('origin');
  });

  it('does not wait for a remote that does not answer', () => {
    board('task', 'list');
    // Git runs this program instead of the one of the server.
    git(ana, 'config', 'remote.origin.uploadpack', 'sleep 30;');
    const begin = Date.now();

    const result = session(ana, 1000);

    expect(Date.now() - begin).toBeLessThan(10_000);
    expect(result?.old).toBeTruthy();
  });

  it('says nothing in a project without a board', () => {
    write(join(ana, '.guild/profile.yaml'), PROFILE.replace('path: .,', 'path: back,'));
    expect(session()).toBeUndefined();

    write(join(luis, 'README.md'), 'x');
    git(luis, 'rm', '--quiet', '-r', 'backlog', 'backlog.config.yml');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');
    expect(session(luis)).toBeUndefined();
  });

  it('still says where the tasks are when the values are too long for Claude Code', () => {
    const developer = { id: 'ana', known: true };
    const found = { tasks: '/shop/.guild/board/backlog/tasks', inProgress: [{ id: 'T-1', title: 'x'.repeat(10_000) }] };

    const context = sessionContext(ana, developer, { board: found });

    expect(context.length).toBeLessThan(10_000);
    expect(context).toContain('/shop/.guild/board/backlog/tasks');
  });

  it('reaches Claude, with the warning that the copies are old', () => {
    write(join(ana, '.guild/profile.yaml'), `${PROFILE}team: [{ id: ana, name: Ana, github: a }]\n`);
    write(join(ana, '.guild/local.yaml'), 'developer: ana\n');
    board('task', 'create', 'Mine');
    start('1');

    const { stdout } = spawnSync(process.execPath, [bin, 'session-start'], { cwd: ana, encoding: 'utf8' });

    const { context } = JSON.parse(stdout) as { context: string };
    expect(context).toContain('id: T-1');
    expect(context).toContain('copies');
    expect(existsSync(join(ana, '.guild/board'))).toBe(true);
  });
});
