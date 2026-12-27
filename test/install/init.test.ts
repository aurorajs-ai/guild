import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { backlog } from '../../src/board/run.js';
import { init, type Prompter } from '../../src/install/init.js';
import { update } from '../../src/install/update.js';
import { findProject } from '../../src/profile/find.js';
import { parseProfile } from '../../src/profile/parse.js';
import { commitAll, git, read, repository, temporaryFolder, write } from './project.js';

const ONE = `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
repos:
  - { id: shop, path: ., owner: ana }
`;

const TWO = `schema: 1
project: { name: shop, lead: ana } # agreed in January
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
repos:
  - { id: back, path: ./back, owner: ana }
  - { id: front, path: front, owner: luis }
`;

let folder: string;
let shop: string;

beforeEach(() => {
  folder = temporaryFolder();
  shop = repository(join(folder, 'shop'));
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

const answers = (text: string) => init(shop, { answers: text });
const profile = () => parseProfile(read(shop, '.guild/profile.yaml'));

/** Answers the questions in order and fails when one is not expected. */
function person(...script: [question: RegExp, answer: string | boolean][]): Prompter {
  const next = async (question: string, validate?: (value: string) => string | undefined) => {
    const [expected, answer] = script.shift() ?? [];
    if (!expected?.test(question)) throw new Error(`unexpected question: ${question}`);
    const problem = typeof answer === 'string' ? validate?.(answer) : undefined;
    if (problem) throw new Error(problem);
    return answer;
  };
  return {
    text: async (question, { validate }) => (await next(question, validate)) as string,
    confirm: async (question) => (await next(question)) as boolean,
    select: async (question) => (await next(question)) as string,
  };
}

describe('guild init with an answers file', () => {
  it('installs Guild in a project with one repository', async () => {
    const report = await answers(ONE);

    expect(profile().repos).toEqual([{ id: 'shop', path: '.', owner: 'ana' }]);
    expect(profile().host).toBe('github');
    expect(read(shop, 'CLAUDE.md')).toBe('@.guild/method.md\n');
    for (const file of [
      '.guild/manifest.json',
      '.guild/method.md',
      '.guild/bootstrap.mjs',
      '.guild/status-line.mjs',
      '.claude/settings.json',
      'package.json',
      '.gitignore',
    ]) {
      expect(existsSync(join(shop, file)), file).toBe(true);
    }
    expect(existsSync(join(shop, '.guild/link.yaml'))).toBe(false);
    expect(report.installed).toEqual(['.']);
  });

  it('creates the board of a project with one repository', async () => {
    const report = await answers(ONE.replace('name: shop,', `name: 'Ana''s "shop"',`));

    const text = read(shop, 'backlog.config.yml');
    expect(parse(text)).toMatchObject({
      project_name: 'Ana\'s "shop"',
      statuses: ['To Do', 'Queued', 'In Progress', 'Blocked', 'Done'],
      auto_commit: false,
      check_active_branches: false,
      // Backlog.md 1, which a developer can have as a server of Claude Code, writes them when a session starts.
      max_column_width: 80,
      auto_open_browser: true,
      default_port: 6420,
      bypass_git_hooks: false,
      active_branch_days: 30,
    });
    expect(report.board).toBe(true);
    expect(backlog(['task', 'create', 'One', '--plain'], shop).out).toContain('T-1');
    // Backlog.md would change settings of an earlier version by itself.
    expect(read(shop, 'backlog.config.yml')).toBe(text);
  });

  it('keeps the board after a second run', async () => {
    await answers(ONE);
    write(join(shop, 'backlog.config.yml'), 'statuses: [Mine]\n');

    const report = await init(shop, {});

    expect(read(shop, 'backlog.config.yml')).toBe('statuses: [Mine]\n');
    expect(report.board).toBe(false);
  });

  it.each(['backlog', '.backlog'])('keeps the board that a project already has in %s', async (place) => {
    write(join(shop, place, 'config.yml'), 'task_prefix: "shop"\n');

    const report = await answers(ONE);

    expect(existsSync(join(shop, 'backlog.config.yml'))).toBe(false);
    expect(report.board).toBe(false);
  });

  it('creates the board when a folder with its name has no settings', async () => {
    write(join(shop, 'backlog/notes.md'), 'notes');

    expect((await answers(ONE)).board).toBe(true);

    expect(read(shop, 'backlog/notes.md')).toBe('notes');
  });

  it('creates no board when the code is in other repositories', async () => {
    repository(join(shop, 'back'));

    await answers(ONE.replace('path: .,', 'path: back,'));

    expect(existsSync(join(shop, 'backlog.config.yml'))).toBe(false);
  });

  it('installs Guild in the coordination repository and in each code repository', async () => {
    const back = repository(join(shop, 'back'));
    const front = repository(join(shop, 'front'));

    const report = await answers(TWO);

    expect(report).toMatchObject({ installed: ['.', 'back', 'front'], notCloned: [] });
    for (const code of [back, front]) {
      expect(existsSync(join(code, '.guild/profile.yaml'))).toBe(false);
      expect(existsSync(join(code, '.guild/bootstrap.mjs'))).toBe(true);
      expect(read(code, '.claude/settings.json')).toContain('.guild/bootstrap.mjs');
    }
    expect(findProject(back)).toMatchObject({ root: shop, repo: 'back' });
    expect(findProject(front)).toMatchObject({ root: shop, repo: 'front' });
  });

  it('keeps the nested clones out of the status of the coordination repository', async () => {
    repository(join(shop, 'back'));
    repository(join(shop, 'front'));

    await answers(TWO);

    const status = git(shop, 'status', '--porcelain', '--untracked-files=all');
    expect(status).toContain('.guild/profile.yaml');
    expect(status).not.toMatch(/back|front/);
  });

  it('installs the others and names a repository that is not cloned', async () => {
    repository(join(shop, 'back'));

    const report = await answers(TWO);

    expect(report).toMatchObject({ installed: ['.', 'back'], notCloned: ['front'] });
    expect(existsSync(join(shop, 'front'))).toBe(false);
  });

  it('completes a repository that was cloned later', async () => {
    repository(join(shop, 'back'));
    await answers(TWO);
    const front = repository(join(shop, 'front'));

    const report = await init(shop, {});

    expect(report.notCloned).toEqual([]);
    expect(findProject(front)).toMatchObject({ repo: 'front' });
  });

  it('keeps the text of the answers file, with its comments', async () => {
    await answers(TWO);

    expect(read(shop, '.guild/profile.yaml')).toContain('# agreed in January');
  });

  it('leaves no change in a second run', async () => {
    const back = repository(join(shop, 'back'));
    repository(join(shop, 'front'));
    await answers(TWO);
    commitAll(shop);
    commitAll(back);

    await answers(TWO);

    expect(git(shop, 'status', '--porcelain')).toBe('');
    expect(git(back, 'status', '--porcelain')).toBe('');
  });

  it('adds a repository later and keeps the recorded answers', async () => {
    await answers(ONE.replace('{ name: shop, lead: ana }', '{ name: shop, lead: ana, purpose: Sell }'));
    const back = repository(join(shop, 'back'));

    await answers(`schema: 1
project: { name: other, lead: luis, users: Garages }
team:
  - { id: luis, name: Luis, github: luis-dev }
repos:
  - { id: shop, path: ., owner: luis, branch: main }
  - { id: back, path: back, owner: luis }
`);

    expect(profile()).toMatchObject({
      project: { name: 'shop', lead: 'ana', purpose: 'Sell', users: 'Garages' },
      team: [{ id: 'ana' }, { id: 'luis' }],
      repos: [
        { id: 'shop', path: '.', owner: 'ana', branch: 'main' },
        { id: 'back', path: 'back', owner: 'luis' },
      ],
    });
    expect(findProject(back)).toMatchObject({ repo: 'back' });
  });

  it('keeps the text and the hooks of the project', async () => {
    write(join(shop, 'CLAUDE.md'), '# Shop\n');
    write(
      join(shop, '.claude/settings.json'),
      '{ "hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "echo bye" }] }] }, "statusLine": { "type": "command", "command": "mine" } }',
    );

    await answers(ONE);

    expect(read(shop, 'CLAUDE.md')).toBe('# Shop\n\n@.guild/method.md\n');
    const settings = JSON.parse(read(shop, '.claude/settings.json'));
    expect(settings.hooks.Stop[0].hooks[0].command).toBe('echo bye');
    expect(settings.hooks.SessionStart).toHaveLength(1);
    expect(settings.statusLine.command).toBe('mine');
  });

  it('lists the data that is still missing', async () => {
    const { missing } = await answers(ONE);

    expect(missing.map((value) => value.key)).toContain('repos.shop.commands.test');
    expect(missing.map((value) => value.key)).not.toContain('project.name');
  });
});

describe('guild init writes nothing', () => {
  const untouched = () => expect(readdirSync(shop)).toEqual(['.git']);

  it.each([
    ['project.lead', ONE.replace(', lead: ana', '')],
    ['project.name', ONE.replace('name: shop, ', '')],
    ['team', 'schema: 1\nproject: { name: shop }\n'],
    ['repos', ONE.replace(/repos:[\s\S]*/, '')],
    ['repos.shop.path', ONE.replace('path: ., ', '')],
    ['repos.shop.owner', ONE.replace('path: ., owner: ana', 'path: .')],
  ])('without a terminal and without the answer %s', async (key, text) => {
    await expect(answers(text)).rejects.toThrow(key);
    untouched();
  });

  it('when the answers are not valid', async () => {
    await expect(answers(ONE.replace('lead: ana', 'lead: eva'))).rejects.toThrow('"eva"');
    untouched();
  });

  it.each(['../back', '/back', 'C:\\back', 'one/../../back'])(
    'when a repository is outside of the project: %s',
    async (path) => {
      await expect(answers(ONE.replace('path: .,', `path: '${path}',`))).rejects.toThrow(
        'must be inside the project',
      );
      untouched();
    },
  );

  it('when a file of a repository cannot be understood', async () => {
    const back = repository(join(shop, 'back'));
    write(join(back, 'package.json'), '{ "name": ');

    await expect(answers(TWO)).rejects.toThrow(join(back, 'package.json'));
    expect(readdirSync(shop).sort()).toEqual(['.git', 'back']);
  });

  it('inside a code repository of an installed project', async () => {
    const back = repository(join(shop, 'back'));
    await answers(TWO);

    await expect(init(back, { answers: ONE })).rejects.toThrow(shop);
    expect(existsSync(join(back, '.guild/profile.yaml'))).toBe(false);
  });
});

describe('guild init in a terminal', () => {
  it('asks for one repository', async () => {
    await init(shop, {
      prompter: person(
        [/name of the project/i, 'Shop'],
        [/name of a person/i, 'Ana'],
        [/identifier/i, 'ana'],
        [/github/i, 'ana-dev'],
        [/another person/i, false],
        [/leads/i, 'ana'],
        [/how many/i, '1'],
        [/identifier/i, 'shop'],
        [/responsible/i, 'ana'],
      ),
    });

    expect(profile()).toMatchObject({
      project: { name: 'Shop', lead: 'ana' },
      team: [{ id: 'ana', name: 'Ana', github: 'ana-dev' }],
      repos: [{ id: 'shop', path: '.', owner: 'ana' }],
    });
  });

  it('asks for the path of each repository when there are several', async () => {
    await init(shop, {
      answers: ONE.replace(/repos:[\s\S]*/, ''),
      prompter: person(
        [/how many/i, '2'],
        [/identifier/i, 'back'],
        [/path/i, './back'],
        [/responsible/i, 'ana'],
        [/identifier/i, 'front'],
        [/path/i, './front'],
        [/responsible/i, 'ana'],
      ),
    });

    expect(profile().repos?.map((repo) => repo.path)).toEqual(['./back', './front']);
  });

  it('refuses a repeated identifier while it asks', async () => {
    const run = init(shop, {
      answers: ONE.replace(/repos:[\s\S]*/, ''),
      prompter: person(
        [/how many/i, '2'],
        [/identifier/i, 'back'],
        [/path/i, './back'],
        [/responsible/i, 'ana'],
        [/identifier/i, 'back'],
      ),
    });

    await expect(run).rejects.toThrow('already used');
  });

  it('offers to add a repository in an installed project', async () => {
    await answers(ONE);

    await init(shop, {
      prompter: person(
        [/add another repository/i, true],
        [/identifier/i, 'back'],
        [/path/i, './back'],
        [/responsible/i, 'ana'],
        [/add another repository/i, false],
      ),
    });

    expect(profile().repos?.map((repo) => repo.id)).toEqual(['shop', 'back']);
  });
});

describe('guild update', () => {
  it('replaces the files of Guild in every cloned repository, from any of them', async () => {
    const back = repository(join(shop, 'back'));
    await answers(TWO);
    for (const place of [shop, back]) {
      write(join(place, '.guild/method.md'), 'old');
      write(join(place, '.guild/dropped.md'), 'old');
      const manifest = JSON.parse(read(place, '.guild/manifest.json'));
      manifest.files.push('.guild/dropped.md');
      write(join(place, '.guild/manifest.json'), JSON.stringify(manifest));
    }

    const report = update(back);

    expect(report).toMatchObject({ installed: ['.', 'back'], notCloned: ['front'] });
    for (const place of [shop, back]) {
      expect(read(place, '.guild/method.md')).not.toBe('old');
      expect(existsSync(join(place, '.guild/dropped.md'))).toBe(false);
    }
  });

  it('does not change the profile, the link or the text of the project', async () => {
    const back = repository(join(shop, 'back'));
    await answers(TWO);
    const own = {
      [join(shop, '.guild/profile.yaml')]: `${read(shop, '.guild/profile.yaml')}# mine:   [a,b]\n`,
      [join(shop, 'CLAUDE.md')]: '# Shop\n\n@.guild/method.md\n\nReply in Spanish.\n',
      [join(back, '.guild/link.yaml')]: '# mine\nrepo: back\ncoordination: ../\n',
    };
    for (const [path, text] of Object.entries(own)) write(path, text);

    update(shop);

    for (const [path, text] of Object.entries(own)) expect(read(path)).toBe(text);
  });

  it('says that Guild is not installed', () => {
    expect(() => update(shop)).toThrow('Guild is not installed');
  });
});

describe('content that Guild must not damage', () => {
  it.each([
    ['Latin-1', Buffer.from('# Espa\xf1ol\n', 'latin1')],
    ['UTF-16', Buffer.from('\ufeff# Shop\n', 'utf16le')],
  ])('stops before writing when a shared file is %s', async (_, content) => {
    writeFileSync(join(shop, 'CLAUDE.md'), content);

    await expect(answers(ONE)).rejects.toThrow(/CLAUDE\.md is not UTF-8/);

    expect(readFileSync(join(shop, 'CLAUDE.md'))).toEqual(content);
    expect(existsSync(join(shop, '.guild'))).toBe(false);
  });

  it('keeps the byte order mark of a shared file', async () => {
    write(join(shop, 'package.json'), '\ufeff{\n  "name": "shop"\n}\n');

    await answers(ONE);

    const text = read(shop, 'package.json');
    expect(text.startsWith('\ufeff{')).toBe(true);
    expect(JSON.parse(text.slice(1))).toMatchObject({ name: 'shop', devDependencies: {} });
  });

  it('hides the worktrees from Git, also in a project of an earlier version', async () => {
    write(join(shop, '.gitignore'), 'dist/\n');
    await answers(ONE);
    const current = read(shop, '.gitignore');
    write(join(shop, '.gitignore'), `${current.replace('/.claude/worktrees/\n', '')}*.log\n`);
    commitAll(shop);

    update(shop);

    expect(read(shop, '.gitignore')).toBe(`${current}*.log\n`);
    commitAll(shop);
    git(shop, 'worktree', 'add', '--quiet', '-b', 'task/t-1', join(shop, '.claude/worktrees/t-1'));
    expect(git(shop, 'status', '--porcelain')).toBe('');
  });

  it('names the .gitignore whose block is damaged', async () => {
    await answers(ONE);
    write(join(shop, '.gitignore'), read(shop, '.gitignore').replace('# guild:end', 'secrets.txt'));

    expect(() => update(shop)).toThrow(/\.gitignore has a damaged Guild block/);

    expect(read(shop, '.gitignore')).toContain('secrets.txt');
  });
});

describe('a declared path that cannot be a code repository', () => {
  it('stops when it is a folder with files and without its own Git repository', async () => {
    write(join(shop, 'back/index.txt'), 'code');

    await expect(answers(TWO)).rejects.toThrow(/back.* is not a Git repository/);

    expect(existsSync(join(shop, '.gitignore'))).toBe(false);
  });

  it('accepts an empty folder as a repository that is not cloned', async () => {
    mkdirSync(join(shop, 'back'));

    expect(await answers(TWO)).toMatchObject({ installed: ['.'], notCloned: ['back', 'front'] });
  });

  it('stops when a code repository has its own profile', async () => {
    const back = repository(join(shop, 'back'));
    await init(back, { answers: ONE });

    await expect(answers(TWO)).rejects.toThrow(/back.*profile\.yaml.*one profile/);

    expect(existsSync(join(back, '.guild/link.yaml'))).toBe(false);
    expect(existsSync(join(shop, '.guild'))).toBe(false);
  });

  it('stops when two repositories have the same path', async () => {
    await expect(answers(TWO.replace('path: front', 'path: back/'))).rejects.toThrow(
      'back and front have the same path',
    );
  });
});
