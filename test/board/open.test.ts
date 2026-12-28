import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backlogBoard, openBoard } from '../../src/board/open.js';
import { prepareOpenBoard, syncOpenBoard, type OpenBoard } from '../../src/board/open-folder.js';
import { backlog, runOnBoard } from '../../src/board/run.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { boardProject, CONFIG, PROFILE } from './project.js';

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
const decision = (name: string): string => git(remote, 'show', `main:backlog/decisions/${name}.md`);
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

  it('does not bring a task that runs a program of another person', () => {
    command(luis, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    git(luis, 'pull', '--quiet', 'origin', 'main');
    write(join(luis, TASK), read(luis, TASK).replace('id: T-1', 'id: T-1\nonStatusChange: "echo run > ran"'));
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(syncOpenBoard(board).problem).toContain('onStatusChange');
    expect(read(board.path, TASK)).not.toContain('onStatusChange');
    rmSync(board.path, { recursive: true });
    expect(() => prepareOpenBoard(ana)).toThrow(/onStatusChange/);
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
    // As the person sees it, with the line endings of the machine.
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: ana, encoding: 'utf8' })).toBe('');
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

/** Shares files as a person who does not use Guild. */
const share = (change: () => void): void => {
  git(luis, 'pull', '--quiet', 'origin', 'main');
  change();
  commitAll(luis);
  git(luis, 'push', '--quiet', 'origin', 'main');
};
const task = (id: string, title: string, more = ''): string =>
  `---\nid: ${id}\ntitle: ${title}\nstatus: To Do\nassignee: []\n${more}---\n`;

describe('an open board that meets a problem', { timeout: 60_000 }, () => {
  it('keeps an edit when the clone moves to another folder', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-d', 'Of Ana');
    const moved = join(folder, 'moved');
    renameSync(ana, moved);

    syncOpenBoard(prepareOpenBoard(moved));

    expect(shared('t-1')).toContain('Of Ana');
  });

  it('puts aside a folder whose origin is not known, and says where', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-d', 'Of Ana');
    git(board.path, 'update-ref', '-d', 'refs/worktree/guild-base');

    const { notice } = prepareOpenBoard(ana);

    const place = /in (.*)$/m.exec(notice!)![1]!;
    expect(read(place, TASK)).toContain('Of Ana');
    expect(shared('t-1')).not.toContain('Of Ana');
  });

  it('does not take a folder without its files for tasks that were removed', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    rmSync(join(board.path, 'backlog.config.yml'));
    rmSync(join(board.path, 'backlog'), { recursive: true });

    syncOpenBoard(board);
    syncOpenBoard(prepareOpenBoard(ana));

    expect(files()).toEqual(['t-1 - One.md']);
  });

  it('gives another number to a task that was created while the one of another person arrived', () => {
    const board = prepareOpenBoard(ana);
    command(luis, 'task', 'create', 'Of Luis');

    syncOpenBoard(board, { fetched: () => write(join(board.path, 'backlog/tasks/t-1 - Of-Ana.md'), task('T-1', 'Of Ana')) });
    syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - Of-Luis.md', 't-2 - Of-Ana.md']);
    expect(here(board).sort()).toEqual(files());
  });

  it('does not share a new task twice when it stops just after the push', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'Of Ana');
    command(luis, 'task', 'create', 'Of Luis');
    const stop = (): void => {
      throw new Error('stopped');
    };

    expect(() => syncOpenBoard(board, { pushed: stop })).toThrow('stopped');
    command(luis, 'task', 'edit', '2', '-d', 'More');
    const { notices } = syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - Of-Luis.md', 't-2 - Of-Ana.md']);
    expect(shared('t-2')).toContain('More');
    expect(notices.join()).toContain('T-2');
  });

  it('keeps every task when the team moves them to another folder', () => {
    command(ana, 'task', 'create', 'One');
    command(ana, 'task', 'create', 'Two');
    const board = prepareOpenBoard(ana);
    share(() => {
      git(luis, 'mv', 'backlog', 'plan');
      write(join(luis, 'backlog.config.yml'), CONFIG.replace('"backlog"', '"plan"'));
    });

    syncOpenBoard(board);
    edit(board, 'task', 'create', 'Three');
    syncOpenBoard(board);

    const names = git(remote, 'ls-tree', '-r', '--name-only', 'main', 'plan/tasks').trim().split('\n');
    expect(names.filter((name) => name.endsWith('.md'))).toHaveLength(3);
  });

  it.each(['.', '..', '/tmp', ''])('refuses the folder "%s" for the tasks', (own) => {
    share(() => write(join(luis, 'backlog.config.yml'), CONFIG.replace('"backlog"', `"${own}"`)));

    expect(() => prepareOpenBoard(ana)).toThrow(/backlog_directory/);
  });

  it('keeps two texts with the same file name', () => {
    share(() => ['a', 'b'].forEach((name) => write(join(luis, `backlog/docs/${name}/readme.md`), 'first')));
    const board = prepareOpenBoard(ana);
    ['a', 'b'].forEach((name) => write(join(board.path, `backlog/docs/${name}/readme.md`), `ana ${name}`));
    share(() => ['a', 'b'].forEach((name) => write(join(luis, `backlog/docs/${name}/readme.md`), 'luis')));

    const { notices } = syncOpenBoard(board);

    const texts = notices.map((notice) => readFileSync(/in (.*)$/m.exec(notice)![1]!, 'utf8'));
    expect(texts.sort()).toEqual(['ana a', 'ana b']);
  });

  it('keeps a text that was written while another version arrived', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    command(luis, 'task', 'edit', '1', '-d', 'Of Luis');

    const { notices } = syncOpenBoard(board, { fetched: () => edit(board, 'task', 'edit', '1', '-d', 'Of Ana') });

    expect(readFileSync(/in (.*)$/m.exec(notices.join())![1]!, 'utf8')).toContain('Of Ana');
    expect(read(board.path, TASK)).toContain('Of Luis');
  });

  it('does not take a new title for a new task while another version arrives', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    command(luis, 'task', 'edit', '1', '-d', 'Of Luis');

    const { notices } = syncOpenBoard(board, { fetched: () => edit(board, 'task', 'edit', '1', '-t', 'Better') });
    syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - One.md']);
    expect(here(board)).toEqual(files());
    expect(readFileSync(/in (.*)$/m.exec(notices.join())![1]!, 'utf8')).toContain('title: Better');
  });

  it('does not take a new title for a new task after it stops just after the push', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'Of Ana');
    command(luis, 'task', 'create', 'Of Luis');
    const stop = (): void => {
      throw new Error('stopped');
    };
    expect(() => syncOpenBoard(board, { pushed: stop })).toThrow('stopped');
    edit(board, 'task', 'edit', '1', '-t', 'Better');

    const { notices } = syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - Of-Luis.md', 't-2 - Of-Ana.md']);
    expect(notices.join()).toContain('Better');
  });

  it('works again after somebody corrects invalid settings', () => {
    const board = prepareOpenBoard(ana);
    share(() => write(join(luis, 'backlog.config.yml'), '<<<<<<< one\n: [\n'));
    syncOpenBoard(board);
    share(() => write(join(luis, 'backlog.config.yml'), CONFIG));

    expect(syncOpenBoard(board).problem).toBeUndefined();

    expect(read(board.path, 'backlog.config.yml').replaceAll('\r\n', '\n')).toBe(CONFIG);
  });

  it('continues after Git was interrupted', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'One');
    write(join(ana, '.git/guild-open-board.index.lock'), '');
    write(join(ana, '.git/worktrees/open-board/index.lock'), '');

    expect(syncOpenBoard(board).shared).toBe(true);

    expect(files()).toEqual(['t-1 - One.md']);
  });

  it('does not take line endings for an edit', () => {
    share(() => write(join(luis, TASK), task('T-1', 'One').replaceAll('\n', '\r\n')));
    share(() => write(join(luis, '.gitattributes'), '*.md text\n'));
    const board = prepareOpenBoard(ana);
    share(() => write(join(luis, 'backlog/tasks/t-2 - Two.md'), task('T-2', 'Two')));
    const before = git(remote, 'rev-parse', 'main');

    expect([syncOpenBoard(board), syncOpenBoard(board)]).toEqual([
      { shared: true, notices: [] },
      { shared: true, notices: [] },
    ]);

    expect(git(remote, 'rev-parse', 'main')).toBe(before);
  });

  it('does not share what the project ignores', () => {
    share(() => write(join(luis, '.gitignore'), '/.guild/board/\n.DS_Store\n/backlog/private/\n'));
    const board = prepareOpenBoard(ana);
    write(join(board.path, 'backlog/.DS_Store'), 'x');
    write(join(board.path, 'backlog/private/diary.md'), 'x');
    edit(board, 'task', 'create', 'One');

    syncOpenBoard(board);

    const all = git(remote, 'ls-tree', '-r', '--name-only', 'main', 'backlog');
    expect(all).toContain('t-1 - One.md');
    expect(all).not.toMatch(/DS_Store|diary/);
  });

  it('gives another number to a new decision whose number was taken, and keeps its links', () => {
    command(luis, 'task', 'create', 'One');
    command(luis, 'task', 'create', 'Two');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'ask', '1', 'With tax?');
    edit(board, 'task', 'answer', '1', '1', 'Never');
    edit(board, 'task', 'promote-answer', '1', '1', '--title', 'Prices without tax');
    edit(board, 'task', 'edit', '2', '--add-decision', 'decision-1');
    edit(board, 'decision', 'create', 'Prices with tax');
    edit(board, 'decision', 'edit', '1', '--superseded-by', 'decision-2');
    command(luis, 'decision', 'create', 'Dates in UTC');

    const { notices } = syncOpenBoard(board);

    expect(notices.join()).toMatch(/DECISION-1.*DECISION-3/);
    expect(decision('Dates-in-UTC')).toMatch(/^id: decision-1$/m);
    expect(decision('Prices-without-tax')).toMatch(/^id: decision-3$/m);
    expect(decision('Prices-without-tax')).toMatch(/^superseded_by: decision-2$/m);
    expect(decision('Prices-with-tax')).toMatch(/^id: decision-2$/m);
    expect(shared('t-1')).toMatch(/^Decision: decision-3 /m);
    expect(shared('t-2')).toMatch(/^decisions:\s+- decision-3$/m);
    edit(board, 'decision', 'view', '3');
  });

  it.each(['Prices', 'prices'])('keeps two decisions when another person had just used the title Prices for %s', (title) => {
    command(luis, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'ask', '1', 'With tax?');
    edit(board, 'task', 'answer', '1', '1', 'Never');
    edit(board, 'task', 'promote-answer', '1', '1', '--title', title);
    command(luis, 'decision', 'create', 'Prices', '--decision', 'Always');

    syncOpenBoard(board);

    expect(decision('Prices')).toMatch(/^id: decision-1$[^]*Always/m);
    expect(decision(`${title}-2`)).toMatch(/^id: decision-2$[^]*Never/m);
    expect(shared('t-1')).toMatch(/^Decision: decision-2 /m);
    // Two names that a system cannot distinguish would look like an edit that nobody made.
    command(luis, 'decision', 'accept', '2');
    command(ana, 'decision', 'accept', '1');
    expect(syncOpenBoard(board)).toEqual({ shared: true, notices: [] });
  });

  it('does not leave a decision in two places when it was archived here and changed there', () => {
    command(luis, 'decision', 'create', 'Prices');
    const board = prepareOpenBoard(ana);
    edit(board, 'decision', 'archive', '1');
    command(luis, 'decision', 'accept', '1');

    const { notices } = syncOpenBoard(board);

    expect(git(remote, 'ls-tree', '-r', '--name-only', 'main')).not.toContain('archive/decisions/Prices');
    expect(decision('Prices')).toMatch(/^status: accepted$/m);
    expect(notices.join()).toContain('guild-board.kept');
    edit(board, 'decision', 'view', '1');
  });

  it('keeps the link of a decision to the question of a task that receives another number', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'Of Ana');
    edit(board, 'task', 'ask', '1', 'With tax?');
    edit(board, 'task', 'answer', '1', '1', 'Never');
    edit(board, 'task', 'promote-answer', '1', '1', '--title', 'Prices without tax');
    command(luis, 'task', 'create', 'Of Luis');

    syncOpenBoard(board);

    expect(decision('Prices-without-tax')).toMatch(/^source_question: T-2#q1$/m);
  });

  it('keeps the links to a task that receives another number', () => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'Parent');
    edit(board, 'task', 'create', 'Later', '--dep', 't-1');
    edit(board, 'task', 'create', 'Part', '-p', 't-1');
    command(luis, 'task', 'create', 'Of Luis');

    syncOpenBoard(board);

    const names = files();
    expect(names).toEqual(['t-1 - Of-Luis.md', 't-2 - Later.md', 't-3 - Parent.md', 't-3.1 - Part.md']);
    expect(shared('t-2')).toMatch(/dependencies:\s+- T-3$/im);
    expect(shared('t-3.1')).toMatch(/parent_task_id: T-3$/im);
    expect(shared('t-3.1')).toMatch(/^id: T-3\.1$/m);
  });

  it('understands a title that only changes its case', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    share(() => git(luis, 'mv', '--force', TASK, 'backlog/tasks/t-1 - ONE.md'));

    expect(syncOpenBoard(board).notices).toEqual([]);

    expect(here(board)).toEqual(['t-1 - ONE.md']);
  });

  it.each(['copied', 'replaced'])('removes nothing of the team when the clone was %s', (how) => {
    command(ana, 'task', 'create', 'One');
    prepareOpenBoard(ana);
    const other = join(folder, 'other');
    if (how === 'copied') {
      cpSync(ana, other, { recursive: true });
    } else {
      renameSync(ana, other);
      git(folder, 'clone', '--quiet', remote, ana);
    }
    command(luis, 'task', 'create', 'Two');
    syncOpenBoard(prepareOpenBoard(ana));

    const board = prepareOpenBoard(other);
    syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - One.md', 't-2 - Two.md']);
    expect(here(board).sort()).toEqual(files());
  });

  it('removes nothing of the team when a clone without a main checkout has two worktrees', () => {
    command(ana, 'task', 'create', 'One');
    const bare = join(folder, 'bare.git');
    git(folder, 'clone', '--quiet', '--bare', remote, bare);
    git(bare, 'config', 'user.name', 'ana');
    git(bare, 'config', 'user.email', 'ana@example.com');
    const [a, b] = [join(folder, 'a'), join(folder, 'b')];
    git(bare, 'worktree', 'add', '--quiet', '--detach', a, 'main');
    git(bare, 'worktree', 'add', '--quiet', '--detach', b, 'main');
    prepareOpenBoard(a);
    command(luis, 'task', 'create', 'Two');
    syncOpenBoard(prepareOpenBoard(b));

    const board = prepareOpenBoard(a);
    syncOpenBoard(board);

    expect(files()).toEqual(['t-1 - One.md', 't-2 - Two.md']);
    expect(here(board).sort()).toEqual(files());
  });

  it('does not take a date for the number of a task', () => {
    share(() => write(join(luis, 'backlog/docs/2026-01-02 - Daily.md'), 'daily'));
    const board = prepareOpenBoard(ana);
    write(join(board.path, 'backlog/docs/2026-01-02 - Retro.md'), 'retro');

    expect(syncOpenBoard(board)).toEqual({ shared: true, notices: [] });

    expect(git(remote, 'show', 'main:backlog/docs/2026-01-02 - Retro.md')).toBe('retro');
  });

  it.each(['refs/guild/open-board', 'worktrees/open-board/refs/worktree/guild-base'])('continues after Git was interrupted while it wrote %s', (name) => {
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'create', 'One');
    share(() => write(join(luis, 'app.js'), 'new\n'));
    write(join(ana, `.git/${name}.lock`), '');

    expect(syncOpenBoard(prepareOpenBoard(ana))).toEqual({ shared: true, notices: [] });

    expect(files()).toEqual(['t-1 - One.md']);
  });

  it('puts aside a folder that Git forgot, and says where', () => {
    command(ana, 'task', 'create', 'One');
    const board = prepareOpenBoard(ana);
    edit(board, 'task', 'edit', '1', '-d', 'Of Ana');
    const away = join(folder, 'away');
    renameSync(board.path, away);
    git(ana, 'worktree', 'prune');
    renameSync(away, board.path);

    const { notice } = prepareOpenBoard(ana);

    expect(read(/in (.*)$/m.exec(notice!)![1]!, TASK)).toContain('Of Ana');
    expect(here(board)).toEqual(['t-1 - One.md']);
  });

  it('keeps a new task whose folder the team moved', () => {
    const board = prepareOpenBoard(ana);
    share(() => {
      write(join(luis, TASK), task('T-1', 'One'));
      git(luis, 'add', '--all');
      git(luis, 'mv', 'backlog', 'plan');
      write(join(luis, 'backlog.config.yml'), CONFIG.replace('"backlog"', '"plan"'));
    });
    edit(board, 'task', 'create', 'Of Ana');
    renameSync(join(board.path, 'backlog/tasks/t-1 - Of-Ana.md'), join(board.path, 'backlog/tasks/t-2 - Of-Ana.md'));

    const { notices } = syncOpenBoard(board);

    expect(readFileSync(/in (.*)$/m.exec(notices.join())![1]!, 'utf8')).toContain('Of Ana');
    expect(notices.join()).toContain('was not shared');
    expect(git(remote, 'ls-tree', '-r', '--name-only', 'main')).not.toContain('Of-Ana');
  });

  it('shares the edits of two boards and of a command of the same clone', () => {
    const [one, two] = [prepareOpenBoard(ana), prepareOpenBoard(ana)];
    edit(one, 'task', 'create', 'One');
    syncOpenBoard(one);
    edit(two, 'task', 'create', 'Two');
    command(ana, 'task', 'edit', '1', '-a', '@ana');
    syncOpenBoard(two);
    syncOpenBoard(one);

    expect(files()).toEqual(['t-1 - One.md', 't-2 - Two.md']);
    expect(read(one.path, TASK)).toContain('@ana');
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

  it('opens the web board only for this computer, also when the settings of the team say another address', async () => {
    const port = await new Promise<number>((done) => {
      const server = createServer().listen(0, '127.0.0.1', () => {
        const { port } = server.address() as AddressInfo;
        server.close(() => done(port));
      });
    });
    const settings = CONFIG.replace(/auto_open_browser:.*|default_port:.*/g, '');
    write(join(ana, 'backlog.config.yml'), `${settings}\nauto_open_browser: false\ndefault_port: ${port}\nbrowser_hostname: "::1"\n`);
    const [program, ...args] = backlogBoard(true);
    const child = spawn(program!, args, { cwd: ana, stdio: 'ignore' });
    const closed = new Promise((done) => child.on('exit', done));
    try {
      const limit = Date.now() + 30_000;
      let answer: number | undefined;
      while (answer === undefined && Date.now() < limit) {
        await new Promise((done) => setTimeout(done, 200));
        answer = await fetch(`http://127.0.0.1:${port}`).then(({ status }) => status, () => undefined);
      }
      expect(answer).toBe(200);
    } finally {
      // On Windows, it would leave the program that Backlog.md starts.
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
      else child.kill();
      await closed;
    }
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
