import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backlog, boardEnvironment, runOnBoard } from '../../src/board/run.js';
import { commitAll, git, read, temporaryFolder, write } from '../install/project.js';
import { boardProject, CONFIG, PROFILE } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let remote: string;
let ana: string;
let luis: string;

beforeEach(() => {
  folder = temporaryFolder();
  ({ remote, ana, luis } = boardProject(folder));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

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

  it.each(['backlog', 'plan [a] #1'])('has only the files of the board in its folder, with the tasks in "%s"', (place) => {
    write(join(ana, '.gitattributes'), '* text=auto\n');
    write(join(ana, 'src/backlog/app.test.js'), 'code\n');
    write(join(ana, 'backlog.config.yml'), CONFIG.replace('directory: "backlog"', `directory: "${place}"`));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');

    board(ana, ['task', 'create', 'One']);
    board(ana, ['task', 'edit', '1', '-s', 'Done']);

    const rules = ['.git', '.gitattributes', '.gitignore'];
    expect(readdirSync(join(ana, '.guild/board')).sort()).toEqual([...rules, 'backlog.config.yml', place].sort());
    expect(git(remote, 'ls-tree', '-r', '--name-only', 'main')).toContain('src/backlog/app.test.js');
    expect(git(ana, 'config', '--list')).not.toContain('sparse');
  });

  it('takes away the code from a folder that an earlier version of Guild made', () => {
    const place = join(ana, '.guild/board');
    git(ana, 'worktree', 'add', '--quiet', '--detach', place, 'origin/main');
    expect(existsSync(join(place, 'app.js'))).toBe(true);

    board(ana, ['task', 'create', 'One']);

    expect(existsSync(join(place, 'app.js'))).toBe(false);
    expect(git(remote, 'ls-tree', '--name-only', 'main')).toContain('app.js');
  });

  it.each([
    ['backlog.config.yml', `${CONFIG}onStatusChange: "echo run > ran"\n`],
    ['backlog/tasks/t-9 - Nine.md', '---\nid: T-9\ntitle: Nine\nstatus: To Do\nonStatusChange: "echo run > ran"\n---\n'],
    ['backlog/tasks/t-9 - Yaml.md', '---yaml\nid: T-9\ntitle: Nine\nstatus: To Do\nonStatusChange: "echo run > ran"\n---\n'],
    ['backlog/tasks/t-9 - Merge.md', '---\nid: T-9\ntitle: Nine\nstatus: To Do\na: &a\n  onStatusChange: "echo run > ran"\n<<: *a\n---\n'],
    ['backlog/sub/backlog.config.yml', `${CONFIG}onStatusChange: "echo run > ran"\n`],
    ['backlog/drafts/draft-1 - Nine.md', '---\nid: DRAFT-1\ntitle: Nine\n"onStatus\\x43hange": "echo run > ran"\n---\n'],
  ])('does not run a program that another person wrote in %s', (file, content) => {
    board(luis, ['task', 'create', 'One']);
    git(luis, 'pull', '--quiet', 'origin', 'main');
    write(join(luis, file), content);
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'edit', '1', '-s', 'Done'])).toThrow(file);

    expect(existsSync(join(ana, '.guild/board/ran'))).toBe(false);
  });

  // On macOS and Windows, a name in another case is the same file.
  it.each(['Backlog.config.yml', 'backlog/Config.yml', 'Backlog/Tasks/t-9 - Nine.md'])(
    'does not run a program that another person wrote in %s, in place of the file with the usual name',
    (file) => {
      board(luis, ['task', 'create', 'One']);
      git(luis, 'pull', '--quiet', 'origin', 'main');
      const isTask = file.endsWith('.md');
      const text = isTask ? '---\nid: T-9\ntitle: Nine\nstatus: To Do\nonStatusChange: "echo run > ran"\n---\n' : `${CONFIG}onStatusChange: "echo run > ran"\n`;
      write(join(folder, 'text'), text);
      const blob = git(luis, 'hash-object', '-w', '--no-filters', join(folder, 'text')).trim();
      if (!isTask) git(luis, 'rm', '--quiet', 'backlog.config.yml');
      git(luis, '-c', 'core.ignorecase=false', 'update-index', '--add', '--cacheinfo', `100644,${blob},${file}`);
      git(luis, 'commit', '--quiet', '-m', 'case');
      git(luis, 'push', '--quiet', 'origin', 'main');

      expect(() => board(ana, ['task', 'edit', '1', '-s', 'Done'])).toThrow(/onStatusChange/);

      expect(existsSync(join(ana, '.guild/board/ran'))).toBe(false);
    },
  );

  it('does not use a task in UTF-16, which Backlog.md can read', () => {
    const text = '\uFEFF---\nid: T-9\ntitle: Nine\nstatus: To Do\nonStatusChange: "echo run > ran"\n---\n';
    mkdirSync(join(luis, 'backlog/tasks'), { recursive: true });
    writeFileSync(join(luis, 'backlog/tasks/t-9 - Nine.md'), text, 'utf16le');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'edit', '9', '-s', 'Done'])).toThrow(/UTF-16/);
  });

  it('does not take the editor from the settings of the team', () => {
    vi.stubEnv('EDITOR', undefined);
    vi.stubEnv('VISUAL', undefined);
    expect(boardEnvironment().EDITOR).toMatch(/^(vi|notepad)$/);

    vi.stubEnv('VISUAL', 'nano');
    expect(boardEnvironment().EDITOR).toBe('nano');
    vi.stubEnv('EDITOR', 'code --wait');
    expect(boardEnvironment().EDITOR).toBe('code --wait');
  });

  it.each(['backlog', 'backlog/docs/other'])('does not use a board with a Git repository inside, in %s', (place) => {
    board(luis, ['task', 'create', 'One']);
    git(luis, 'pull', '--quiet', 'origin', 'main');
    write(join(luis, 'backlog.config.yml'), CONFIG.replace(/auto_commit:.*/, 'auto_commit: true'));
    // Git takes a folder with these names as a repository, and its settings can have programs.
    write(join(luis, place, 'HEAD'), 'ref: refs/heads/main\n');
    write(join(luis, place, 'config'), '[core]\n\tbare = false\n\tworktree = .\n\tfsmonitor = "echo run > ran; false"\n');
    write(join(luis, place, 'objects/keep'), '');
    write(join(luis, place, 'refs/keep'), '');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'edit', '1', '-s', 'Done'])).toThrow(/HEAD/);
  });

  it('does not follow a link in place of a task', () => {
    // Windows needs a permission to create a link, and Git can write one without it.
    const blob = git(luis, 'rev-parse', 'HEAD:app.js').trim();
    git(luis, 'update-index', '--add', '--cacheinfo', `120000,${blob},backlog/tasks/t-9 - Nine.md`);
    git(luis, 'commit', '--quiet', '-m', 'link');
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'list'])).toThrow(/t-9 - Nine\.md is a link/);
  });

  it('does not use tasks that a filter of Git would change', () => {
    write(join(luis, '.gitattributes'), '*.md filter=lfs\n');
    git(luis, 'add', '.gitattributes');
    git(luis, 'commit', '--quiet', '-m', 'filter');
    git(luis, 'push', '--quiet', 'origin', 'main');
    // The board of this project has only its settings.
    expect(board(ana, ['task', 'list']).code).toBe(0);

    write(join(luis, 'backlog/tasks/t-9 - Nine.md'), 'pointer\n');
    git(luis, '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.required=false', 'add', 'backlog');
    git(luis, 'commit', '--quiet', '-m', 'task');
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'list'])).toThrow(/filter/);
  });

  it('accepts an image of the board that Git keeps in another place', () => {
    write(join(luis, '.gitattributes'), '*.png filter=lfs\n');
    write(join(luis, 'backlog/images/shot.png'), 'pointer\n');
    git(luis, '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.required=false', 'add', '--all');
    git(luis, 'commit', '--quiet', '-m', 'image');
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);
  });

  it('does not stop for a task that Backlog.md cannot read', () => {
    write(join(luis, 'backlog/tasks/t-9 - Nine.md'), '---\nid: T-9\ntitle: [\n---\nIn C:\\users\n');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);
  });

  it('does not use tasks that Git would write in another encoding', () => {
    write(join(luis, '.gitattributes'), '*.ps1 working-tree-encoding=UTF-16LE\n');
    commitAll(luis);
    git(luis, 'push', '--quiet', 'origin', 'main');
    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);

    git(luis, 'pull', '--quiet', 'origin', 'main');
    write(join(luis, '.gitattributes'), '[attr]other working-tree-encoding=UTF-16LE\n*.md other\n');
    git(luis, 'add', '.gitattributes');
    git(luis, 'commit', '--quiet', '-m', 'encoding');
    git(luis, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'list'])).toThrow(/working-tree-encoding/);
  });

  it('accepts a task that only speaks of onStatusChange', () => {
    board(ana, ['task', 'create', 'Use onStatusChange', '-d', 'onStatusChange: "echo run" in C:\\x\\users']);

    expect(board(ana, ['task', 'edit', '1', '-s', 'Done']).code).toBe(0);
  });

  it('takes a text of several lines from the input', () => {
    const input = 'First line\r\nSecond "line"\n';
    const run = (...args: string[]) => spawnSync(process.execPath, [bin, 'board', 'run', ...args], { cwd: ana, encoding: 'utf8', input });

    expect(run('task', 'create', 'One', '-d', '-', '--ac', 'Shows it').status).toBe(0);
    expect(run('task', 'edit', '1', '--plan=-').status).toBe(0);

    const task = sharedTask('t-1 - One.md').replaceAll('\r', '');
    expect(task.match(/First line\nSecond "line"\n/g)).toHaveLength(2);
    expect(task).toContain('Shows it');
  });

  it('waits for a text that comes late', () => {
    const late = `setTimeout(() => console.log('Late text'), 1000)`;
    const command = `"${process.execPath}" -e "${late}" | "${process.execPath}" "${bin}" board run task create One -d -`;

    const { status, stderr } = spawnSync(command, { cwd: ana, encoding: 'utf8', shell: true });

    expect(status, stderr).toBe(0);
    expect(sharedTask('t-1 - One.md')).toContain('Late text');
  });

  it('refuses a text that is not UTF-8', () => {
    const command = [bin, 'board', 'run', 'task', 'create', 'One', '-d', '-'];
    const { status, stderr } = spawnSync(process.execPath, command, { cwd: ana, encoding: 'utf8', input: Buffer.from('café', 'latin1') });

    expect(status).not.toBe(0);
    expect(stderr).toContain('UTF-8');
    expect(commits()).toEqual(['state']);
  });

  it.each([
    ['nothing in the input', ['-d', '-'], ' \n', /input is empty/],
    ['two texts from the input', ['-d', '-', '--plan', '-'], 'Text', /only one/],
  ])('refuses %s', (_, args, input, message) => {
    const command = [bin, 'board', 'run', 'task', 'create', 'One', ...args];
    const { status, stderr } = spawnSync(process.execPath, command, { cwd: ana, encoding: 'utf8', input });

    expect(status).not.toBe(0);
    expect(stderr).toMatch(message);
    expect(commits()).toEqual(['state']);
  });

  it('says in the help how to give a text of several lines', () => {
    expect(board(ana, ['task', 'create', '--help']).out).toMatch(/With Guild.* - /s);
    expect(board(ana, ['task', 'list', '--plain']).out).not.toContain('With Guild');
  });

  it('does not run a command that stays open', () => {
    expect(() => board(ana, ['task', 'list', '--plain', '--watch'])).toThrow(/--watch/);
  });

  it.each(['false', 'true'])('does not ask the developer to sign a change of the board, with auto_commit: %s', (auto) => {
    write(join(ana, 'backlog.config.yml'), CONFIG.replace(/auto_commit:.*/, `auto_commit: ${auto}`));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');
    git(ana, 'config', 'commit.gpgsign', 'true');
    git(ana, 'config', 'gpg.program', 'guild-has-no-such-program');

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);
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

  it.each([
    ['a task', 'backlog/tasks/t-1 - One.md', false],
    ['a file of the code', 'app.js', false],
    ['a new file', 'notes.md', false],
    ['a new file that is in the index', 'notes.md', true],
  ])('does not lose a change that somebody left in the folder: %s', (_, file, staged) => {
    write(join(ana, 'backlog.config.yml'), CONFIG.replace('"backlog"\n', '"./backlog/"\n'));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');
    board(ana, ['task', 'create', 'One']);
    const place = join(ana, '.guild/board');
    write(join(place, file), 'by hand\n');
    if (staged) git(place, 'add', file);

    expect(() => board(ana, ['task', 'list'])).toThrow(file);

    expect(read(place, file)).toBe('by hand\n');
  });

  it('keeps the files that Git ignores in the folder', () => {
    write(join(ana, '.gitignore'), '/.guild/board/\n*.log\n');
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');
    board(ana, ['task', 'list']);
    write(join(ana, '.guild/board/my.log'), 'mine');

    board(ana, ['task', 'create', 'One']);

    expect(read(ana, '.guild/board/my.log')).toBe('mine');
  });

  it('keeps what is in the folder after an interruption, in another place', () => {
    board(ana, ['task', 'list']);
    writeFileSync(join(ana, '.git/guild-board.busy'), '');
    write(join(ana, '.guild/board/notes.md'), 'mine');

    const { code, err } = board(ana, ['task', 'create', 'One']);

    expect(code).toBe(0);
    const [kept = ''] = readdirSync(join(ana, '.git')).filter((name) => name.startsWith('guild-board.interrupted'));
    expect(read(ana, '.git', kept, 'notes.md')).toBe('mine');
    expect(err).toContain(kept);
  });

  it('refuses a folder that is not its own also after an interruption', () => {
    writeFileSync(join(ana, '.git/guild-board.busy'), '');
    write(join(ana, '.guild/board/notes.txt'), 'mine');

    expect(() => board(ana, ['task', 'list'])).toThrow(/Move it away/);

    expect(read(ana, '.guild/board/notes.txt')).toBe('mine');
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

  it('does not touch the checkout when the folder has an empty .git', () => {
    mkdirSync(join(ana, '.guild/board/.git'), { recursive: true });
    write(join(ana, 'app.js'), 'unfinished\n');

    expect(() => board(ana, ['task', 'list'])).toThrow('Move it away');

    expect(read(ana, 'app.js')).toBe('unfinished\n');
  });

  it('works in a copy of the clone', () => {
    board(ana, ['task', 'create', 'One']);
    const copy = join(folder, 'copy');
    cpSync(ana, copy, { recursive: true });
    board(ana, ['task', 'create', 'Two']);

    expect(board(copy, ['task', 'create', 'Three'])).toMatchObject({ code: 0 });
  });

  it('says what to do with a folder that Git forgot', () => {
    board(ana, ['task', 'create', 'One']);
    const [path, away] = [join(ana, '.guild/board'), join(folder, 'away')];
    renameSync(path, away);
    git(ana, 'worktree', 'prune');
    renameSync(away, path);

    expect(() => board(ana, ['task', 'create', 'Two'])).toThrow('Move it away');
  });

  it('works after the clone moves to another folder', () => {
    board(ana, ['task', 'create', 'One']);
    const moved = join(folder, 'moved');
    renameSync(ana, moved);

    expect(board(moved, ['task', 'create', 'Two']).code).toBe(0);
  });

  it('shares the first task of a board whose folder is not in Git yet', () => {
    git(ana, 'rm', '--quiet', '-r', 'backlog');
    write(join(ana, 'backlog.config.yml'), CONFIG.replace('"backlog"\n', '"planning"\n'));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);

    expect(git(remote, 'ls-tree', '-r', '--name-only', 'main')).toContain('planning/tasks/t-1 - One.md');
  });

  it('uses the board that a project already has in .backlog', () => {
    git(ana, 'rm', '--quiet', '-r', 'backlog', 'backlog.config.yml');
    write(join(ana, '.backlog/config.yml'), CONFIG.replace(/backlog_directory.*\n/, ''));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);

    expect(git(remote, 'ls-tree', '-r', '--name-only', 'main')).toContain('.backlog/tasks/t-1 - One.md');
  });

  it.each(['main checkout', 'linked worktree'])('ignores the variables that Git gives to a hook in a %s', (place) => {
    let clone = ana;
    if (place === 'linked worktree') {
      clone = join(ana, '.claude/worktrees/one');
      git(ana, 'worktree', 'add', '--quiet', '-b', 'one', clone);
    }
    write(join(clone, 'private.js'), 'private\n');
    commitAll(clone);
    write(join(clone, 'app.js'), 'unfinished\n');
    const state = (): string => git(clone, 'rev-parse', 'HEAD') + git(clone, 'status', '--porcelain');
    const before = state();
    const gitDir = git(clone, 'rev-parse', '--absolute-git-dir').trim();

    const { status, stderr } = spawnSync(process.execPath, [bin, 'board', 'run', 'task', 'create', 'One'], {
      cwd: clone,
      encoding: 'utf8',
      env: { ...process.env, GIT_DIR: gitDir, GIT_INDEX_FILE: join(gitDir, 'index'), BACKLOG_CWD: clone },
    });

    expect(status, stderr).toBe(0);
    expect(shared()).toEqual(['t-1 - One.md']);
    expect(git(remote, 'ls-tree', '--name-only', 'main')).not.toContain('private.js');
    expect(state()).toBe(before);
  });

  it('continues after a command that was interrupted', () => {
    board(ana, ['task', 'create', 'One']);
    const place = join(ana, '.guild/board');
    const gitDir = git(place, 'rev-parse', '--absolute-git-dir').trim();
    const stopped: typeof backlog = (args, folder) => {
      backlog(args, folder);
      // A process that is killed leaves everything as it is.
      writeFileSync(join(gitDir, 'index.lock'), '');
      throw new Error('killed');
    };

    expect(() => board(ana, ['task', 'create', 'Two'], stopped)).toThrow();

    expect(board(ana, ['task', 'create', 'Three']).code).toBe(0);
    expect(shared()).toEqual(['t-1 - One.md', 't-2 - Three.md']);
  });

  it('does not lose the commits that somebody made in the folder', () => {
    board(ana, ['task', 'list']);
    const place = join(ana, '.guild/board');
    git(place, 'switch', '--quiet', '--create', 'feature');
    commitAll(place);
    const mine = git(ana, 'rev-parse', 'feature');

    expect(() => board(ana, ['task', 'list'])).toThrow(/commits/);

    expect(git(ana, 'rev-parse', 'feature')).toBe(mine);
  });

  it('says that it is not known when the connection ends during the push', () => {
    const program: typeof backlog = (args, place) => {
      const result = backlog(args, place);
      git(ana, 'remote', 'set-url', 'origin', join(folder, 'missing.git'));
      return result;
    };

    expect(() => board(ana, ['task', 'create', 'One'], program)).toThrow(/not known[^]*before you repeat/);
  });

  it('accepts a repository with files that Git always shows as changed', () => {
    git(ana, 'config', 'core.autocrlf', 'false');
    write(join(ana, 'win.txt'), 'one\r\n');
    commitAll(ana);
    write(join(ana, '.gitattributes'), '*.txt text\n');
    git(ana, 'add', '.gitattributes');
    git(ana, 'commit', '--quiet', '-m', 'attributes');
    git(ana, 'push', '--quiet', 'origin', 'main');

    board(ana, ['task', 'list']);

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);
    expect(git(remote, 'show', '--name-only', '--format=', 'main').trim()).toBe('backlog/tasks/t-1 - One.md');
  });

  it('does not share the tags of the developer', () => {
    git(ana, 'tag', '-a', 'private', '-m', 'x');
    git(ana, 'config', 'push.followTags', 'true');

    board(ana, ['task', 'create', 'One']);

    expect(git(remote, 'tag')).toBe('');
  });

  it('makes one commit when Backlog.md makes its own', () => {
    write(join(ana, 'backlog.config.yml'), CONFIG.replace('auto_commit: false', 'auto_commit: true'));
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');
    writeFileSync(join(ana, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 1\n');
    chmodSync(join(ana, '.git/hooks/pre-commit'), 0o755);

    expect(board(ana, ['task', 'create', 'One']).code).toBe(0);

    expect(commits()).toEqual(['chore(board): add t-1 - One [skip ci]', 'state', 'state']);
  });

  it('hides its folder from Git also in a branch without the rule', () => {
    git(ana, 'rm', '--quiet', '.gitignore');
    commitAll(ana);

    board(ana, ['task', 'list']);

    expect(git(ana, 'status', '--porcelain')).toBe('');
  });

  it('says that a project with several repositories has no board yet', () => {
    write(join(ana, '.guild/profile.yaml'), `${PROFILE}  - { id: back, path: back, branch: main }\n`);

    expect(() => board(ana, ['task', 'list'])).toThrow(/other repositories/);
  });

  it('says that a project whose only repository is another one has no board yet', () => {
    write(join(ana, '.guild/profile.yaml'), PROFILE.replace('path: .,', 'path: back,'));

    expect(() => board(ana, ['task', 'list'])).toThrow(/other repositories/);
  });

  it('says how to create the board when the main branch has none', () => {
    git(ana, 'rm', '--quiet', '-r', 'backlog', 'backlog.config.yml');
    commitAll(ana);
    git(ana, 'push', '--quiet', 'origin', 'main');

    expect(() => board(ana, ['task', 'list'])).toThrow(/no board/);
  });

  it.each(['board', 'browser', 'init', '--project'])('does not run "%s", which is not a change of a task', (name) => {
    expect(() => board(ana, [name])).toThrow(name);
  });
});
