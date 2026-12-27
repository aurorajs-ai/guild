import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runOnBoard } from '../../src/board/run.js';
import { boardForSession, startTask, syncTasks } from '../../src/board/state.js';
import { sessionContext } from '../../src/session-context.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { boardProject, CONFIG, PROFILE } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let remote: string;
let ana: string;
let luis: string;
let text: string;
let pulls: { headRefName: string; baseRefName: string; state: string; mergedAt: string | null; url: string; isCrossRepository: boolean }[];
let asked: number;

beforeEach(() => {
  folder = temporaryFolder();
  ({ remote, ana, luis } = boardProject(folder));
  text = '';
  pulls = [];
  asked = 0;
});

// On Windows, the program of a remote that does not answer keeps the folder until it ends, and `maxRetries` does
// not wait for it.
afterEach(async () => {
  const limit = Date.now() + 30_000;
  for (;;) {
    try {
      rmSync(folder, { recursive: true, force: true });
      return;
    } catch (error) {
      if (Date.now() > limit) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}, 40_000);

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
/** Shares a file as a person who does not use Guild. */
const share = (file: string, content: string): void => {
  git(luis, 'pull', '--quiet', 'origin', 'main');
  write(join(luis, file), content);
  commitAll(luis);
  git(luis, 'push', '--quiet', 'origin', 'main');
};
const start = (name: string, id = 'ana', take = false, clone = ana): void =>
  startTask(name, clone, { developer: { id, known: true }, take, output });

const LATER = '2999-01-01T00:00:00Z';
const PULL = { headRefName: 'task/t-1', baseRefName: 'main', state: 'MERGED', mergedAt: LATER, url: 'https://x/pull/3', isCrossRepository: false };
const gh = (): string => {
  asked += 1;
  return JSON.stringify(pulls);
};
const sync = (clone = ana): void => syncTasks(clone, { output, gh });

describe('guild board start', { timeout: 60_000 }, () => {
  it.each(['T-1', 't-1', '1'])('starts a prepared task named %s', (name) => {
    board('task', 'create', 'Filter orders');

    start(name);

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
    expect(task('t-1')).toContain('@ana');
    expect(text).toContain('T-1');
    expect(text).toContain('task/t-1');
  });

  it('refuses a task with an open question, and shows where it is', () => {
    board('task', 'create', 'Filter orders');
    board('task', 'ask', '1', 'Does a partly paid order count?');
    board('task', 'ask', '1', 'And a cancelled one?');
    board('task', 'answer', '1', '2', 'No', '--author', '@ana');

    expect(() => start('1')).toThrow(/open functional question[^]*t-1 - Filter-orders\.md/);

    expect(task('t-1')).toMatch(/^status: To Do$/m);
  });

  it('starts a task when its last question has an answer', () => {
    board('task', 'create', 'Filter orders');
    board('task', 'ask', '1', 'Does a partly paid order count?');
    board('task', 'answer', '1', '1', 'Yes', '--author', '@ana');

    start('1');

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
  });

  it('refuses a finished task', () => {
    board('task', 'create', 'Filter orders', '-s', 'Done');

    expect(() => start('1')).toThrow(/finished/);
  });

  it('takes the task of another person only with a confirmation', () => {
    board('task', 'create', 'Filter orders', '-a', '@luis');

    expect(() => start('1')).toThrow(/@luis.*--take/);
    expect(task('t-1')).toMatch(/^status: To Do$/m);

    start('1', 'ana', true);

    expect(task('t-1')).toContain('@ana');
    expect(task('t-1')).not.toContain('@luis');
    expect(task('t-1')).toMatch(/^status: In Progress$/m);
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

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
  });

  it('does not take a number that only ends like another one', () => {
    board('task', 'create', 'One');

    expect(() => start('11')).toThrow(/no task 11/i);
  });

  it('understands the name without its sign', () => {
    board('task', 'create', 'Filter orders', '-a', 'Ana');

    start('1');

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
  });

  it('finds a number that has zeros before it', () => {
    share('backlog/tasks/t-007 - Zeros.md', '---\nid: T-007\ntitle: Zeros\nstatus: To Do\nassignee: []\n---\n');

    expect(() => start('8')).toThrow(/no task 8/i);
    start('7');

    expect(task('t-007')).toMatch(/^status: In Progress$/m);
  });

  it('refuses the second of two people who start the same task', () => {
    board('task', 'create', 'Filter orders');
    start('1', 'luis', false, luis);

    expect(() => start('1')).toThrow(/@luis/);
  });

  it('does not take the task of a third person who took it in the meantime', () => {
    board('task', 'create', 'Filter orders', '-a', '@luis');
    // Before the first push of Ana arrives, Marta takes the task.
    const marta = join(folder, 'marta');
    git(folder, 'clone', '--quiet', remote, marta);
    git(marta, 'config', 'user.name', 'Marta');
    git(marta, 'config', 'user.email', 'marta@example.com');
    const file = join(marta, 'backlog/tasks/t-1 - Filter-orders.md');
    write(file, read(marta, 'backlog/tasks/t-1 - Filter-orders.md').replace('@luis', '@marta'));
    commitAll(marta);
    write(join(remote, 'hooks/pre-receive'), `#!/bin/sh\nread old new ref\nif [ ! -f once ]; then touch once; unset GIT_QUARANTINE_PATH; git update-ref "$ref" refs/heads/marta; exit 1; fi\n`);
    chmodSync(join(remote, 'hooks/pre-receive'), 0o755);
    git(remote, 'fetch', '--quiet', marta, 'main:refs/heads/marta');

    expect(() => start('1', 'ana', true)).toThrow(/@marta/);

    expect(task('t-1')).toContain('@marta');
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

    expect(task('t-1')).toMatch(/^status: Done$/m);
    expect(task('t-1')).toContain('https://x/pull/3');
    expect(task('t-2')).toMatch(/^status: Done$/m);
    expect(text).toContain('T-1');
    expect(Number(git(remote, 'rev-list', '--count', 'main'))).toBe(before + 1);
  });

  it('ends a blocked task that was merged', () => {
    board('task', 'create', 'One');
    start('1');
    board('task', 'edit', '1', '-s', 'Blocked');
    pulls = [PULL];

    sync();

    expect(task('t-1')).toMatch(/^status: Done$/m);
  });

  it.each([
    ['is open', { state: 'OPEN', mergedAt: null }],
    ['was closed without a merge', { state: 'CLOSED', mergedAt: null }],
    ['was merged before the last start', { mergedAt: '2020-01-01T00:00:00Z' }],
    ['was merged to another branch', { baseRefName: 'develop' }],
    ['is of another task', { headRefName: 'task/t-11' }],
    ['comes from a fork', { isCrossRepository: true }],
  ])('leaves a task whose pull request %s', (_, change) => {
    board('task', 'create', 'One');
    start('1');
    pulls = [{ ...PULL, ...change }];

    sync();

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
  });

  it('waits for another pull request of the same task that is still open', () => {
    board('task', 'create', 'One');
    start('1');
    pulls = [{ ...PULL, state: 'OPEN', mergedAt: null }, PULL];

    sync();

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
  });

  it('ends a task although a fork has an open pull request with the same branch', () => {
    board('task', 'create', 'One');
    start('1');
    pulls = [{ ...PULL, state: 'OPEN', mergedAt: null, isCrossRepository: true }, PULL];

    sync();

    expect(task('t-1')).toMatch(/^status: Done$/m);
  });

  it('ends the other tasks when Backlog.md cannot change one', () => {
    board('task', 'create', 'One');
    start('1');
    share('backlog/tasks/task-1 - Old.md', '---\nid: TASK-1\ntitle: Old\nstatus: In Progress\nassignee: []\n---\n');
    pulls = [{ ...PULL, headRefName: 'task/task-1' }, PULL];

    sync();

    expect(task('t-1')).toMatch(/^status: Done$/m);
    expect(text).toContain('TASK-1');
  });

  it('works in a project that keeps its board in .backlog and has code in backlog', () => {
    git(luis, 'mv', 'backlog', '.backlog');
    git(luis, 'rm', '--quiet', 'backlog.config.yml');
    write(join(luis, '.backlog/config.yml'), CONFIG.replace(/backlog_directory.*\n/, ''));
    share('backlog/index.js', 'code\n');

    board('task', 'create', 'One');
    start('1');

    expect(boardForSession(ana, { developer: { id: 'ana', known: true }, gh })).toEqual({
      tasks: join(ana, '.guild/board/.backlog/tasks'),
      inProgress: [{ id: 'T-1', title: 'One' }],
    });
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

    expect(task('t-1')).toMatch(/^status: In Progress$/m);
  });
});

describe('the board at session start', { timeout: 60_000 }, () => {
  const session = (clone = ana, timeout = 20_000) =>
    boardForSession(clone, { developer: { id: 'ana', known: true }, gh, timeout });

  it.each([
    ['', 'backlog'],
    ['backlog_directory: "plan"\n', 'plan'],
  ])('gives the folder of a new board, where Git has no file yet (%j)', (line, place) => {
    git(luis, 'rm', '--quiet', '-r', 'backlog');
    write(join(luis, 'backlog.config.yml'), CONFIG.replace(/backlog_directory.*\n/, line));
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(session()).toEqual({ tasks: join(ana, '.guild/board', place, 'tasks'), inProgress: [] });
  });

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

    expect(read(luis, '.guild/board/backlog/tasks/t-1 - One.md')).toMatch(/^status: Done$/m);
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
    git(ana, 'config', 'remote.origin.uploadpack', 'sleep 8;');
    const begin = Date.now();

    const result = session(ana, 1000);

    expect(Date.now() - begin).toBeLessThan(7000);
    expect(result?.old).toBeTruthy();
  });

  it('does not wait for a push that does not end, and the next command works', () => {
    board('task', 'create', 'One');
    start('1');
    pulls = [PULL];
    git(ana, 'config', 'remote.origin.receivepack', 'sleep 12;');
    const begin = Date.now();

    const result = session(ana, 4000);

    expect(Date.now() - begin).toBeLessThan(11_000);
    expect(result?.old).toContain('not known');
    git(ana, 'config', '--unset', 'remote.origin.receivepack');
    sync();
    expect(task('t-1')).toMatch(/^status: Done$/m);
  });

  it('gives the time that is left to GitHub', () => {
    board('task', 'create', 'One');
    start('1');
    let given: number | undefined;

    boardForSession(ana, {
      developer: { id: 'ana', known: true },
      timeout: 20_000,
      gh: (_args, _folder, timeout) => {
        given = timeout;
        return '[]';
      },
    });

    expect(given).toBeGreaterThan(0);
    expect(given).toBeLessThan(20_000);
  });

  it.each([
    ['a folder', 'backlog/tasks/notes.md/x.txt', 'x'],
    ['a text as history', 'backlog/tasks/t-8 - A.md', '---\nid: T-8\nworkflow_history: none\n---\n'],
    ['an empty history', 'backlog/tasks/t-8 - A.md', '---\nid: T-8\nworkflow_history:\n  -\n---\n'],
    ['invalid YAML', 'backlog/tasks/t-8 - A.md', '---\nid: [\n---\n'],
  ])('reads the other tasks beside %s', (_, file, content) => {
    board('task', 'create', 'One');
    start('1');
    share(file, content);

    expect(session()).toMatchObject({ inProgress: [{ id: 'T-1', title: 'One' }] });
    expect(session()?.old).toBeUndefined();
  });

  it('reads an assignee without quotes, which Backlog.md accepts', () => {
    share('backlog/tasks/t-1 - One.md', '---\nid: T-1\ntitle: One\nstatus: In Progress\nassignee: [@luis, @ana]\n---\n');

    expect(session()).toMatchObject({ inProgress: [{ id: 'T-1', title: 'One' }] });
  });

  it('keeps the last known version after an interrupted command without connection', () => {
    board('task', 'create', 'One');
    start('1');
    write(join(ana, '.git/guild-board.busy'), '');
    git(ana, 'remote', 'set-url', 'origin', join(folder, 'missing.git'));

    expect(session()).toMatchObject({ inProgress: [{ id: 'T-1', title: 'One' }] });
  });

  it('says that the tasks are not here in a first session without connection', () => {
    git(ana, 'remote', 'set-url', 'origin', join(folder, 'missing.git'));

    const result = session();

    expect(result?.tasks).toBeUndefined();
    expect(result?.old).toContain('origin');
  });

  it('says where it put the files of an interrupted command', () => {
    board('task', 'list');
    write(join(ana, '.guild/board/backlog/tasks/t-9 - Note.md'), 'Marta said yes');
    write(join(ana, '.git/guild-board.busy'), '');

    expect(session()?.notice).toContain('guild-board.interrupted-');
  });

  it('does not say to delete the lock of another session', () => {
    board('task', 'list');
    write(join(ana, '.git/guild-board.lock'), String(process.pid));

    const result = session(ana, 500);

    expect(result?.old).toMatch(/another session/i);
    expect(result?.old).not.toContain('delete');
  });

  it('says nothing in a project without a board', () => {
    write(join(ana, '.guild/profile.yaml'), PROFILE.replace('path: .,', 'path: back,'));
    expect(session()).toBeUndefined();

    write(join(luis, 'README.md'), 'x');
    git(luis, 'rm', '--quiet', '-r', 'backlog', 'backlog.config.yml');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');
    expect(session(luis)).toBeUndefined();
    expect(existsSync(join(luis, '.guild/board'))).toBe(false);
  });

  it('still says where the tasks are when the values are too long for Claude Code', () => {
    const developer = { id: 'ana', known: true };
    const found = { tasks: '/shop/.guild/board/backlog/tasks', inProgress: [{ id: 'T-1', title: 'x'.repeat(10_000) }] };

    const context = sessionContext(ana, developer, { board: found });

    expect(context.length).toBeLessThan(10_000);
    expect(context).toContain('/shop/.guild/board/backlog/tasks');
    expect(context).toContain('developer: ana');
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
