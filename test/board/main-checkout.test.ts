import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { bringBranch } from '../../src/board/folder.js';
import { prepareOpenBoard, syncOpenBoard } from '../../src/board/open-folder.js';
import { backlog, runOnBoard } from '../../src/board/run.js';
import { boardForSession } from '../../src/board/state.js';
import { sessionContext } from '../../src/session-context.js';
import { addWorktree } from '../../src/worktree/add.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { boardProject } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));
const TASK = 'backlog/tasks/t-1 - One.md';

let folder: string;
let ana: string;
let luis: string;

beforeEach(() => {
  folder = temporaryFolder();
  ({ ana, luis } = boardProject(folder));
  // `git` of the tests has this value, and each Git must read the files in the same way.
  for (const clone of [ana, luis]) git(clone, 'config', 'core.autocrlf', 'false');
  // Guild adds this rule to the `.gitignore` of a project.
  write(join(luis, '.git/info/exclude'), '/.claude/worktrees/\n');
});

afterEach(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

const quiet = { out: () => {}, err: () => {} };
const board = (clone: string, ...args: string[]): void => {
  if (runOnBoard(args, clone, { output: quiet }) !== 0) throw new Error(`failed: ${args.join(' ')}`);
};
const session = (clone: string) =>
  boardForSession(clone, { developer: { id: 'luis', known: true }, gh: () => '[]', timeout: 20_000 });
const head = (clone: string, name = 'HEAD'): string => git(clone, 'rev-parse', name).trim();
/** Ana changes the code and shares it. */
const shareCode = (file: string, content: string): void => {
  write(join(ana, file), content);
  commitAll(ana);
  git(ana, 'push', '--quiet', 'origin', 'main');
};

describe('the main checkout', { timeout: 60_000 }, () => {
  it('has the task that another person assigned, when a session starts', () => {
    board(ana, 'task', 'create', 'One', '--assignee', '@luis');

    expect(session(luis)?.main).toBeUndefined();

    expect(read(luis, TASK)).toMatch(/^assignee:\n {2}- '@luis'$/m);
    expect(git(luis, 'status', '--porcelain')).toBe('');
  });

  it('has no change of a person when Git writes the line endings of Windows', () => {
    git(luis, 'config', 'core.autocrlf', 'true');
    board(ana, 'task', 'create', 'One');
    session(luis);
    board(ana, 'task', 'edit', 'T-1', '--assignee', '@luis');

    expect(session(luis)?.main).toBeUndefined();

    expect(read(luis, TASK)).toMatch(/^assignee:\r\n {2}- '@luis'\r$/m);
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: luis, encoding: 'utf8' })).toBe('');
  });

  it('has the change of its own command', () => {
    board(ana, 'task', 'create', 'One');

    expect(existsSync(join(ana, TASK))).toBe(true);
  });

  it('has what the open board brings', () => {
    const open = prepareOpenBoard(luis);
    board(ana, 'task', 'create', 'One');

    syncOpenBoard(open);

    expect(existsSync(join(luis, TASK))).toBe(true);
    expect(git(luis, 'status', '--short', '--branch')).toBe('## main...origin/main\n');
  });

  it('has the last version after the creation of a worktree', async () => {
    shareCode('new.js', 'new\n');

    await addWorktree(luis, 'task/t-1', quiet);

    expect(read(luis, 'new.js')).toBe('new\n');
  });

  it('moves with the changes of a person in other files', () => {
    write(join(luis, 'app.js'), 'half\n');
    write(join(luis, 'mine.md'), 'mine\n');
    git(luis, 'add', 'mine.md');
    board(ana, 'task', 'create', 'One');

    expect(session(luis)?.main).toBeUndefined();

    expect(existsSync(join(luis, TASK))).toBe(true);
    expect(read(luis, 'app.js')).toBe('half\n');
    expect(git(luis, 'status', '--porcelain').split('\n').sort()).toEqual(['', ' M app.js', 'A  mine.md']);
  });

  it('stays when a changed file also changed in the remote, and the session says it', () => {
    git(luis, 'config', 'merge.autoStash', 'true');
    write(join(luis, 'app.js'), 'half\n');
    shareCode('app.js', 'theirs\n');
    const before = head(luis);

    const found = session(luis);

    expect(head(luis)).toBe(before);
    expect(read(luis, 'app.js')).toBe('half\n');
    expect(git(luis, 'stash', 'list')).toBe('');
    expect(found?.main).toMatch(/is not current.*app\.js/s);
    const text = sessionContext(luis, { known: false }, { board: found });
    expect(parse(text.slice(text.indexOf('project:'))).board.main).toBe(found?.main);
    expect(text).toContain('"main" says');
  });

  it('stays when the remote has a file that is here and that Git ignores', () => {
    write(join(luis, '.git/info/exclude'), 'settings.local\n');
    write(join(luis, 'settings.local'), 'mine\n');
    shareCode('settings.local', 'theirs\n');

    expect(session(luis)?.main).toContain('settings.local');

    expect(read(luis, 'settings.local')).toBe('mine\n');
  });

  it('stays in the branch of a person, and the session says it', () => {
    git(luis, 'switch', '--quiet', '--create', 'fix/title');
    board(ana, 'task', 'create', 'One');
    const before = head(luis);

    expect(session(luis)?.main).toMatch(/has the branch fix\/title/);

    expect(head(luis)).toBe(before);
    expect(head(luis, 'main')).toBe(before);
  });

  it('stays when it has its own commits', () => {
    write(join(luis, 'mine.md'), 'mine\n');
    commitAll(luis);
    const before = head(luis);
    board(ana, 'task', 'create', 'One');

    expect(session(luis)?.main).toMatch(/is not current/);

    expect(head(luis)).toBe(before);
  });

  it('never receives a board that would run a program', async () => {
    shareCode('backlog.config.yml', `${read(ana, 'backlog.config.yml')}onStatusChange: "echo run"\n`);
    const before = head(luis);

    expect(session(luis)?.old).toContain('onStatusChange');
    await addWorktree(luis, 'task/t-1', quiet);

    expect(head(luis)).toBe(before);
  });

  it('is not ahead of its remote after the open board shares a task', () => {
    const open = prepareOpenBoard(luis);
    backlog(['task', 'create', 'One'], open.path);

    expect(syncOpenBoard(open).shared).toBe(true);

    expect(existsSync(join(luis, TASK))).toBe(true);
    expect(git(luis, 'status', '--short', '--branch')).toBe('## main...origin/main\n');
  });

  it('waits for another Git that brings the same branch', async () => {
    shareCode('new.js', 'new\n');
    const lock = join(luis, '.git/refs/remotes/origin/main.lock');
    const other = spawn(process.execPath, [
      '-e',
      `const fs = require('node:fs'); fs.writeFileSync(process.argv[1], ''); console.log('ready');
       setTimeout(() => fs.rmSync(process.argv[1]), 700);`,
      lock,
    ]);
    await once(other.stdout, 'data');

    expect(bringBranch(luis, 'main')).toBe(head(ana));
  });

  it('says why the remote does not answer', () => {
    git(luis, 'remote', 'set-url', 'origin', join(folder, 'missing.git'));

    expect(() => bringBranch(luis, 'main')).toThrow(/missing\.git/);
  });

  it('is current after several commands at the same time', async () => {
    shareCode('new.js', 'new\n');
    const run = (...args: string[]): Promise<string> =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [bin, ...args], { cwd: luis });
        let text = '';
        for (const stream of [child.stdout, child.stderr]) {
          stream.setEncoding('utf8').on('data', (part: string) => {
            text += part;
          });
        }
        child.on('close', (code) => resolve(code === 0 ? 'ok' : text));
      });

    const results = await Promise.all([
      run('worktree', 'add', 'task/t-1'),
      run('board', 'run', 'task', 'create', 'One'),
      run('worktree', 'add', 'task/t-2'),
      run('board', 'run', 'task', 'list'),
      run('worktree', 'add', 'task/t-3'),
    ]);

    expect(results).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    expect(read(luis, 'new.js')).toBe('new\n');
    expect(existsSync(join(luis, TASK))).toBe(true);
    expect(git(luis, 'status', '--porcelain')).toBe('');
  });
});
