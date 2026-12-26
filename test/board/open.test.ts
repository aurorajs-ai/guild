import { chmodSync, existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openBoard, prepareOpenBoard, syncOpenBoard, type OpenBoard } from '../../src/board/open.js';
import { backlog, runOnBoard } from '../../src/board/run.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { boardProject, PROFILE } from './project.js';

let folder: string;
let remote: string;
let ana: string;
let luis: string;

beforeEach(() => {
  folder = temporaryFolder();
  ({ remote, ana, luis } = boardProject(folder));
});

afterEach(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

const quiet = { out: () => {}, err: () => {} };
const command = (clone: string, ...args: string[]): void => {
  if (runOnBoard(args, clone, { output: quiet }) !== 0) throw new Error(`failed: ${args.join(' ')}`);
};
/** What a person does in the open board. */
const edit = ({ path }: OpenBoard, ...args: string[]): void => {
  const { code, out, err } = backlog(args, path);
  if (code !== 0) throw new Error(out + err);
};
const files = (): string[] =>
  git(remote, 'ls-tree', '-r', '-z', '--name-only', 'main', 'backlog/tasks')
    .split('\0')
    .filter((file) => file.endsWith('.md'))
    .map((file) => file.slice('backlog/tasks/'.length));
const shared = (id: string): string =>
  git(remote, 'show', `main:backlog/tasks/${files().find((file) => file.startsWith(`${id} `))}`);
const here = ({ path }: OpenBoard): string[] =>
  readdirSync(join(path, 'backlog/tasks')).filter((name) => name.endsWith('.md'));
const TASK = 'backlog/tasks/t-1 - One.md';

describe('the open board', { timeout: 60_000 }, () => {
  it('has the tasks of the main branch, and the checkout stays as it was', () => {
    command(luis, 'task', 'create', 'One');
    git(ana, 'switch', '--quiet', '--create', 'work');
    write(join(ana, 'app.js'), 'unfinished\n');
    const before = git(ana, 'status', '--porcelain');

    const board = prepareOpenBoard(ana);

    expect(here(board)).toEqual(['t-1 - One.md']);
    expect(git(ana, 'status', '--porcelain')).toBe(before);
  });

  it('shares an edit, a new task and a removed one, and nothing else', () => {
    command(ana, 'task', 'create', 'One');
    command(ana, 'task', 'create', 'Two');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-a', '@luis');
    edit(board, 'task', 'create', 'Three');
    edit(board, 'task', 'archive', '2');
    write(join(board.path, 'notes.txt'), 'mine');

    expect(syncOpenBoard(board)).toEqual({ shared: true, notices: [] });

    expect(shared('t-1')).toContain('@luis');
    expect(files()).toEqual(['t-1 - One.md', 't-3 - Three.md']);
    expect(git(remote, 'ls-tree', '--name-only', 'main')).toContain('app.js');
    expect(git(remote, 'ls-tree', '--name-only', 'main')).not.toContain('notes.txt');
    expect(git(remote, 'log', '-1', '--format=%s', 'main')).toMatch(/^chore\(board\): .*\[skip ci\]/);
    expect(read(board.path, 'notes.txt')).toBe('mine');
  });

  it('makes no commit without an edit', () => {
    const board = prepareOpenBoard(ana);
    const before = git(remote, 'rev-parse', 'main');

    syncOpenBoard(board);

    expect(git(remote, 'rev-parse', 'main')).toBe(before);
  });

  it('shows the changes of the others beside an edit of another task', () => {
    command(ana, 'task', 'create', 'One');
    command(ana, 'task', 'create', 'Two');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-a', '@ana');
    command(luis, 'task', 'edit', '2', '-t', 'Second');
    command(luis, 'task', 'create', 'Three');

    expect(syncOpenBoard(board)).toEqual({ shared: true, notices: [] });

    expect(here(board).sort()).toEqual(['t-1 - One.md', 't-2 - Second.md', 't-3 - Three.md']);
    expect(shared('t-1')).toContain('@ana');
    expect(files()).toEqual(['t-1 - One.md', 't-2 - Second.md', 't-3 - Three.md']);
  });

  it('lets Claude change the board of the same clone while it is open', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'Of the person');

    command(ana, 'task', 'edit', '1', '-s', 'Blocked');
    expect(here(board)).toContain('t-2 - Of-the-person.md');
    syncOpenBoard(board);

    expect(read(board.path, TASK)).toContain('status: Blocked');
    expect(files()).toEqual(['t-1 - One.md', 't-2 - Of-the-person.md']);
  });

  it.each([
    ['the same task', ['-d', 'Of Luis']],
    ['its title, and so its file', ['-t', 'Other title']],
  ])('keeps the version of the team when it changed %s, and the other one in a file', (_, change) => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-d', 'Of Ana');
    command(luis, 'task', 'edit', '1', ...change);
    const team = shared('t-1');

    const { notices } = syncOpenBoard(board);

    expect(shared('t-1')).toBe(team);
    expect(here(board)).toEqual(files());
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain('t-1');
    const place = /in (.*)$/m.exec(notices[0]!)![1]!;
    expect(readFileSync(place, 'utf8')).toContain('Of Ana');
    expect(git(ana, 'status', '--porcelain')).toBe('');
  });

  it('does not repeat a task that was archived here and changed there', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'archive', '1');
    command(luis, 'task', 'edit', '1', '-d', 'Of Luis');

    const { notices } = syncOpenBoard(board);

    expect(notices).toHaveLength(1);
    expect(git(remote, 'ls-tree', '-r', '--name-only', 'main')).not.toContain('archive/tasks/t-1');
    expect(shared('t-1')).toContain('Of Luis');
  });

  it('gives another number to a new task whose number was taken', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'Of Ana');
    command(luis, 'task', 'create', 'Of Luis');

    const { notices } = syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - Of-Luis.md', 't-2 - Of-Ana.md']);
    expect(shared('t-2')).toMatch(/^id: T-2$/m);
    expect(here(board).sort()).toEqual(files());
    expect(notices.join()).toMatch(/T-1.*T-2/i);
  });

  it('keeps an edit without a connection and shares it later', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-a', '@ana');
    renameSync(remote, `${remote}.away`);

    expect(syncOpenBoard(board).shared).toBe(false);
    expect(read(board.path, TASK)).toContain('@ana');
    // It also opens again, with what was not shared.
    expect(read(prepareOpenBoard(ana).path, TASK)).toContain('@ana');

    renameSync(`${remote}.away`, remote);
    expect(syncOpenBoard(board).shared).toBe(true);
    expect(shared('t-1')).toContain('@ana');
  });

  it('keeps an edit when the remote refuses the push, and says why', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'One');
    write(join(remote, 'hooks/update'), '#!/bin/sh\necho protected branch >&2\nexit 1\n');
    chmodSync(join(remote, 'hooks/update'), 0o755);

    const { shared: done, problem } = syncOpenBoard(board);

    expect(done).toBe(false);
    expect(problem).toContain('protected branch');
    expect(here(board)).toEqual(['t-1 - One.md']);
  });

  it('brings a change of the code without files of the code', () => {
    const board = prepareOpenBoard(ana);
    write(join(luis, 'app.js'), 'new\n');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');
    edit(board, 'task', 'create', 'One');

    syncOpenBoard(board);

    expect(git(remote, 'show', 'main:app.js')).toBe('new\n');
    expect(existsSync(join(board.path, 'app.js'))).toBe(false);
  });

  it('says that there is no board in the main branch or in a project with several repositories', () => {
    write(join(ana, '.guild/profile.yaml'), PROFILE.replace('path: .,', 'path: back,'));
    expect(() => prepareOpenBoard(ana)).toThrow(/not available yet/);

    git(luis, 'rm', '--quiet', '-r', 'backlog', 'backlog.config.yml');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');
    expect(() => prepareOpenBoard(luis)).toThrow(/guild init/);
  });
});

describe('guild board', { timeout: 60_000 }, () => {
  it('shares while Backlog.md is open and brings what is new', async () => {
    command(ana, 'task', 'create', 'One');
    let text = '';
    const output = { out: (part: string) => void (text += part), err: (part: string) => void (text += part) };
    // It edits a task, waits until the remote has it and until the task of Luis arrives.
    const program = join(folder, 'program.mjs');
    write(
      program,
      `import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const file = ${JSON.stringify(TASK)};
writeFileSync(file, readFileSync(file, 'utf8').replace('title: One', 'title: Edited'));
const limit = Date.now() + 40000;
const wait = async (ready) => { while (!ready()) { if (Date.now() > limit) process.exit(9); await new Promise((r) => setTimeout(r, 200)); } };
await wait(() => execFileSync('git', ['show', 'main:' + file], { cwd: ${JSON.stringify(remote)}, encoding: 'utf8' }).includes('Edited'));
writeFileSync(${JSON.stringify(join(folder, 'shared'))}, '');
await wait(() => readdirSync('backlog/tasks').some((name) => name.startsWith('t-2 ')));
writeFileSync(file, readFileSync(file, 'utf8').replace('Edited', 'Last'));
process.exit(3);
`,
    );
    const open = openBoard(ana, { web: false, output, command: () => [process.execPath, program], every: 300, fetchEvery: 600 });
    const limit = Date.now() + 40_000;
    while (!existsSync(join(folder, 'shared')) && Date.now() < limit) await new Promise((done) => setTimeout(done, 200));
    command(luis, 'task', 'create', 'Two');

    expect(await open).toBe(3);

    // The last edit was made just before it closed.
    expect(git(remote, 'show', `main:${TASK}`)).toContain('title: Last');
    expect(text).toBe('');
  });

  it('says at the end what was not shared', async () => {
    command(ana, 'task', 'create', 'One');
    let text = '';
    const output = { out: () => {}, err: (part: string) => void (text += part) };
    const program = join(folder, 'program.mjs');
    write(program, `import { appendFileSync, renameSync } from 'node:fs';
renameSync(${JSON.stringify(remote)}, ${JSON.stringify(`${remote}.away`)});
appendFileSync(${JSON.stringify(TASK)}, 'more');
`);

    await openBoard(ana, { web: false, output, command: () => [process.execPath, program], every: 300, fetchEvery: 600 });

    expect(text).toMatch(/not shared/);
    expect(text).toContain('.guild');
  });
});
