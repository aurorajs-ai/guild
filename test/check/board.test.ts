import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { boardState } from '../../src/check/board.js';
import { reportText, sessionStartMessage } from '../../src/check/report.js';
import { init } from '../../src/install/init.js';
import { parseProfile } from '../../src/profile/parse.js';
import { commitAll, git, read, repository, temporaryFolder, write } from '../install/project.js';
import { COMPLETE } from './project.js';

const ONE = COMPLETE.replace(/ {2}- \{ id: front.*\n/, '').replace('id: back, path: ./back', 'id: shop, path: .');
const profile = parseProfile(ONE);

let folder: string;
let shop: string;

beforeEach(async () => {
  folder = temporaryFolder();
  shop = repository(join(folder, 'shop'));
  await init(shop, { answers: ONE });
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

const open = (): string => '{"protected":false}';
const settings = (change: (text: string) => string): void =>
  write(join(shop, 'backlog.config.yml'), change(read(shop, 'backlog.config.yml')));

describe('the board in guild check', () => {
  it('has nothing to say after the installation', () => {
    expect(boardState(shop, profile, open)).toEqual({ problems: [], notes: [] });
  });

  it('reports a project without a board', () => {
    rmSync(join(shop, 'backlog.config.yml'));

    const { problems } = boardState(shop, profile, open);

    expect(problems).toEqual([{ message: 'The project has no board', command: 'npx --no guild init' }]);
  });

  it('names the statuses that are missing', () => {
    settings((text) => text.replace(/statuses:.*/, 'statuses: ["To Do", "In Progress", "Done"]'));

    const [problem] = boardState(shop, profile, open).problems;

    expect(problem?.message).toContain('Queued, Blocked');
    expect(problem?.message).toContain('backlog.config.yml');
  });

  it('reports a board whose last status is not Done', () => {
    settings((text) =>
      text.replace(/statuses:.*/, 'statuses: ["To Do", "Queued", "In Progress", "Done", "Blocked"]'),
    );

    expect(boardState(shop, profile, open).problems[0]?.message).toContain('last');
  });

  it.each([
    ['', 'check_active_branches'],
    ['check_active_branches: true\n', 'check_active_branches'],
    ['checkActiveBranches: true\n', 'check_active_branches'],
  ])('reports a board that also reads the copies of the tasks in other branches (%j)', (line, name) => {
    settings((text) => text.replace(/check_active_branches:.*\n/, line));

    const [problem] = boardState(shop, profile, open).problems;

    expect(problem?.message).toContain(name);
    expect(problem?.command).toBe('npx --no guild board run config set checkActiveBranches false');
  });

  it('reports a board that runs a program when a status changes', () => {
    settings((text) => `${text}onStatusChange: "echo run"\n`);

    expect(boardState(shop, profile, open).problems[0]?.message).toContain('onStatusChange');
  });

  it('reads the settings that a project already has in .backlog', () => {
    rmSync(join(shop, 'backlog.config.yml'));
    write(join(shop, '.backlog/config.yml'), 'statuses: ["To Do", "Done"]\n');

    expect(boardState(shop, profile, open).problems[0]?.message).toContain('.backlog/config.yml');
  });

  it('reports settings that cannot be read', () => {
    settings(() => 'statuses: [');

    expect(boardState(shop, profile, open).problems[0]?.message).toContain('not valid YAML');
  });

  it('accepts what Backlog.md accepts: a repeated key and another case', () => {
    settings((text) => text.replace(/statuses:.*/, 'labels: []\nstatuses: ["to do", "queued", "in progress", "blocked", "done"]'));

    expect(boardState(shop, profile, open).problems).toEqual([]);
  });

  it.each(['backlog/config.yaml', '.backlog/config.yaml'])('finds the settings in %s', (file) => {
    const text = read(shop, 'backlog.config.yml');
    rmSync(join(shop, 'backlog.config.yml'));
    write(join(shop, file), text);

    expect(boardState(shop, profile, open).problems).toEqual([]);
  });

  describe('with a remote', () => {
    beforeEach(() => {
      const remote = join(folder, 'remote.git');
      git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
      git(shop, 'switch', '--quiet', '--create', 'main');
      git(shop, 'remote', 'add', 'origin', remote);
    });
    const push = (): void => {
      commitAll(shop);
      git(shop, 'push', '--quiet', 'origin', 'main');
    };

    it('says that the board must reach the main branch', () => {
      const text = read(shop, 'backlog.config.yml');
      rmSync(join(shop, 'backlog.config.yml'));
      push();
      write(join(shop, 'backlog.config.yml'), text);

      expect(boardState(shop, profile, open).problems[0]?.message).toMatch(/backlog.config.yml.*not in main/);
    });

    it('uses the board of the main branch in an older branch, and does not create another one', async () => {
      push();
      git(shop, 'switch', '--quiet', '--create', 'old');
      rmSync(join(shop, 'backlog.config.yml'));

      expect(boardState(shop, profile, open).problems).toEqual([]);
      expect((await init(shop, {})).board).toBe(false);
      expect(existsSync(join(shop, 'backlog.config.yml'))).toBe(false);
    });

    it('checks the statuses of the main branch', () => {
      const text = read(shop, 'backlog.config.yml');
      settings((current) => current.replace('"Queued", ', ''));
      push();
      write(join(shop, 'backlog.config.yml'), text);

      expect(boardState(shop, profile, open).problems[0]?.message).toContain('Queued');
    });
  });

  it('says that a protected branch needs a permission, which is not a problem by itself', () => {
    const asked: string[][] = [];
    const { problems, notes } = boardState(shop, profile, (args) => {
      asked.push([...args]);
      return '{"protected":true}';
    });

    expect(asked[0]).toContain('repos/{owner}/{repo}/branches/main');
    expect(problems).toEqual([]);
    expect(notes[0]).toMatch(/main.*protected.*without a pull request/);
  });

  it('says that the protection was not checked when GitHub cannot be read', () => {
    const { problems, notes } = boardState(shop, profile, () => {
      throw new Error('gh is not installed');
    });

    expect(problems).toEqual([]);
    expect(notes[0]).toContain('gh is not installed');
  });

  it('does not ask GitHub when nobody gives it the way', () => {
    expect(boardState(shop, profile)).toEqual({ problems: [], notes: [] });
  });

  it('checks nothing in a project with other repositories', () => {
    expect(boardState(shop, parseProfile(COMPLETE), open)).toEqual({ problems: [], notes: [] });
  });
});

describe('the board in the messages', () => {
  const readiness = {
    ready: false,
    repositories: [{ id: 'shop', ready: false }],
    tools: [],
    missing: [],
    board: {
      problems: [{ message: 'The project has no board', command: 'npx --no guild init' }],
      notes: ['A note'],
    },
    developer: { id: 'ana', known: true },
    team: ['ana'],
  };

  it('shows the problems and the notes in the report', () => {
    expect(reportText(readiness)).toContain(
      'Board:\n  The project has no board\n    npx --no guild init\n  A note\n',
    );
  });

  it('shows only the problems when a session starts', () => {
    const message = sessionStartMessage(readiness);

    expect(message).toBe('Guild: The project has no board: npx --no guild init');
  });
});
