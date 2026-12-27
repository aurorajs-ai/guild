import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { installCommand } from '../../src/check/tools.js';
import { init } from '../../src/install/init.js';
import { commitAll, git, repository, temporaryFolder, write } from '../install/project.js';
import { COMPLETE_PROFILE, edited } from '../profile/fixture.js';
import {
  COMPLETE,
  installGuild,
  project,
  SUPERPOWERS,
  withClaude,
  WITHOUT_BACK_TEST,
} from './project.js';

let folder: string;
let env: NodeJS.ProcessEnv;

beforeEach(() => {
  folder = temporaryFolder();
  env = withClaude(folder, [SUPERPOWERS]);
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Starts a session in a folder and returns the message that the developer sees. */
const session = (cwd: string, checkout = cwd): string | undefined => start(cwd, checkout).message;

/** Starts a session in a folder and returns what the developer sees and what Claude receives. */
function start(cwd: string, checkout = cwd): { message?: string; context: string } {
  const result = spawnSync(
    process.execPath,
    [join(checkout, '.guild', 'bootstrap.mjs'), 'session-start'],
    {
      // Only the input says where the session is.
      cwd: tmpdir(),
      env,
      encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd }),
    },
  );
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  const { systemMessage, hookSpecificOutput } = JSON.parse(result.stdout);
  expect(hookSpecificOutput.hookEventName).toBe('SessionStart');
  const context: string = hookSpecificOutput.additionalContext;
  // Claude also receives everything that the developer sees.
  if (systemMessage) expect(context.startsWith(systemMessage)).toBe(true);
  return { message: systemMessage, context };
}

/** Reads the values that Claude receives after the message and the first line. */
const values = (context: string) => parse(context.slice(context.indexOf('project:')));

describe('session start without the packages', () => {
  it.each([
    ['package-lock.json', 'npm install'],
    ['pnpm-lock.yaml', 'pnpm install'],
    ['yarn.lock', 'yarn install'],
    ['bun.lock', 'bun install'],
    ['bun.lockb', 'bun install'],
  ])('with %s shows "%s"', async (lockfile, command) => {
    const shop = await project(folder, COMPLETE);
    write(join(shop, lockfile), '');

    const message = session(shop);

    expect(message).toContain('Guild is not installed');
    expect(message).toMatch(new RegExp(`: ${command}$`));
    expect(installCommand(shop)).toBe(command);
  });

  it('says it in a clone although the coordination repository has them', async () => {
    const shop = await project(folder, COMPLETE);
    installGuild(shop);

    expect(session(join(shop, 'back'))).toContain('Guild is not installed');
  });

  it('says it in a worktree outside of the main checkout, where npx does not find them', async () => {
    const shop = await project(folder, COMPLETE);
    installGuild(shop);
    commitAll(shop);
    const task = join(folder, 'task');
    git(shop, 'worktree', 'add', '--quiet', task);

    // Claude Code can start the file of the main checkout for a session of the worktree.
    expect(session(task, shop)).toContain('Guild is not installed');
  });

  it('says it in a worktree when the main checkout does not have them either', async () => {
    const shop = await project(folder, COMPLETE);
    commitAll(shop);
    const task = join(shop, '.claude', 'worktrees', 'task');
    git(shop, 'worktree', 'add', '--quiet', task);

    expect(session(task, shop)).toContain('Guild is not installed');
  });
});

describe('session start with the packages', () => {
  async function installed(profile: string): Promise<string> {
    const shop = await project(folder, profile);
    installGuild(shop);
    return shop;
  }

  it('shows nothing when everything is available', async () => {
    const shop = await installed(COMPLETE);
    mkdirSync(join(shop, 'docs'));

    expect(session(shop)).toBeUndefined();
    expect(session(join(shop, 'docs'), shop)).toBeUndefined();
  });

  it('warns that Guild will not work when a tool is missing', async () => {
    const shop = await installed(WITHOUT_BACK_TEST);
    env = withClaude(folder, []);

    const message = session(shop);

    expect(message).toContain('Guild will not work');
    expect(message).toContain('Superpowers is not installed');
    expect(message).toContain('claude plugin install superpowers@claude-plugins-official');
    expect(message).not.toContain('value');
  });

  it('names the person of a value that belongs to somebody else', async () => {
    const shop = await installed(WITHOUT_BACK_TEST);
    write(join(shop, '.guild/local.yaml'), 'developer: luis\n');

    const message = session(shop);

    expect(message).toContain('1 value is missing');
    expect(message).toContain('@ana: 1');
    expect(message).not.toContain('Yours');
  });

  it('lists the values of the current developer', async () => {
    const profile = WITHOUT_BACK_TEST.replace('security: { surface: [] }\n', '').replace(
      'format: { run: d }',
      'format: null',
    );
    const shop = await installed(`${profile}pending:\n  - { key: security.surface, owner: luis }\n`);
    write(join(shop, '.guild/local.yaml'), 'developer: ana\n');

    const message = session(shop);

    expect(message).toContain('3 values are missing');
    expect(message).toContain('Yours: repos.back.commands.test, repos.back.commands.format');
    expect(message).toContain('@luis: 1');
    expect(message).toContain('/guild-setup');
  });

  it('asks for the identity when it cannot say which values are yours', async () => {
    const shop = await installed(WITHOUT_BACK_TEST);

    expect(session(shop)).toContain('npx --no guild identity <ana|luis>');
  });

  it('shows the error of an invalid profile and does not stop the session', async () => {
    const shop = await installed(COMPLETE);
    write(join(shop, '.guild/profile.yaml'), 'schema: 1\ntoken: x\n');

    const { message, context } = start(shop);

    expect(message).toContain('2:1 token: unknown key');
    expect(context).toBe(message);
  });
});

describe('profile values at session start', () => {
  const COMMANDS = {
    back: {
      install: { run: 'npm ci', verified: '2027-01-08' },
      build: { notApplicable: 'Interpreted service' },
      test: { run: 'npm test' },
      format: { run: 'npm run format' },
      start: { notApplicable: 'Library' },
    },
    front: {
      install: { run: 'npm ci' },
      build: { run: 'npm run build' },
      test: { run: 'npm test' },
      format: { run: 'npm run format' },
      start: { run: 'npm start -- --port {WEB_PORT}' },
    },
  };

  const PORTS = [
    { name: 'WEB_PORT', port: 4200 },
    { name: 'API_PORT', port: 4300 },
  ];

  async function installed(profile = COMPLETE_PROFILE): Promise<string> {
    const shop = await project(folder, profile);
    installGuild(shop);
    installGuild(join(shop, 'back'));
    write(join(shop, '.guild/local.yaml'), 'developer: ana\n');
    return shop;
  }

  it('gives every repository in the coordination repository, without a message', async () => {
    const shop = await installed();

    const { message, context } = start(shop);

    expect(message).toBeUndefined();
    expect(context).toContain(join(shop, '.guild', 'profile.yaml'));
    expect(values(context)).toEqual({
      project: { language: 'es' },
      triage: {
        minor: 'Change a label',
        medium: 'Add a filter',
        complex: 'Change the payment flow',
      },
      architecture: { needsApproval: ['new module'] },
      security: { surface: ['authentication'] },
      developer: 'ana',
      repos: [
        { id: 'back', folder: join(shop, 'back'), branch: 'main', commands: COMMANDS.back, ports: [] },
        { id: 'front', folder: join(shop, 'front'), branch: 'main', commands: COMMANDS.front, ports: PORTS },
      ],
      missing: [],
    });
  });

  it('gives only the current repository in a clone', async () => {
    const shop = await installed();
    const back = join(shop, 'back');

    const { context } = start(back);

    expect(values(context).repos).toEqual([
      { id: 'back', folder: back, branch: 'main', commands: COMMANDS.back, ports: [] },
    ]);
  });

  it('gives the folder of the worktree, not the one of the main checkout', async () => {
    const shop = repository(join(folder, 'shop'));
    const answers = COMPLETE_PROFILE.replace(/ {2}# The web shop\.[^]*?(?=architecture:)/, '').replace(
      './back',
      '.',
    );
    await init(shop, { answers });
    commitAll(shop);
    const task = join(shop, '.claude', 'worktrees', 'task');
    git(shop, 'worktree', 'add', '--quiet', task);
    installGuild(task);

    expect(values(start(task, shop).context).repos).toMatchObject([{ id: 'back', folder: task }]);
  });

  it.each(['shop', 'back'])('gives the same in a worktree of %s without packages', async (name) => {
    const shop = await installed();
    const clone = name === 'shop' ? shop : join(shop, name);
    commitAll(clone);
    const task = join(clone, '.claude', 'worktrees', 'task');
    git(clone, 'worktree', 'add', '--quiet', task);

    const { message, context } = start(task, clone);

    expect(message).toBeUndefined();
    expect(values(context).triage).toEqual(values(start(clone).context).triage);
  });

  it('gives the ports of the checkout', async () => {
    const shop = await installed();
    const front = join(shop, 'front');
    installGuild(front);
    commitAll(front);
    const task = join(front, '.claude', 'worktrees', 'task');
    git(front, 'worktree', 'add', '--quiet', task);
    const portsIn = (place: string): number[] =>
      values(start(place).context).repos[0].ports.map(({ port }: { port: number }) => port);

    expect(portsIn(front)).toEqual([4200, 4300]);
    expect(portsIn(task)).toEqual([4201, 4301]);
    expect(portsIn(task)).toEqual([4201, 4301]);
  });

  it('gives the folders of the clones in a worktree of the coordination repository', async () => {
    const shop = await installed();
    commitAll(shop);
    const task = join(folder, 'task');
    git(shop, 'worktree', 'add', '--quiet', task);
    installGuild(task);

    const { repos } = values(start(task).context);

    expect(repos[0].folder).toBe(join(shop, 'back'));
  });

  it('says which value is missing, who answers it and that nobody recorded the developer', async () => {
    const profile = edited('surface: [ authentication ]', 'surface: null');
    const shop = await installed(`${profile}pending:\n  - { key: security.surface, owner: luis }\n`);
    rmSync(join(shop, '.guild/local.yaml'));

    const { message, context } = start(shop);

    expect(message).toContain('1 value is missing');
    expect(values(context)).toMatchObject({
      security: { surface: null },
      developer: null,
      missing: [{ key: 'security.surface', owner: 'luis' }],
    });
  });

  it('names only the missing values that it gives', async () => {
    const shop = await installed(
      edited('purpose: Sell spare parts', 'purpose: null', edited('test: { run: npm test }', 'test: null')),
    );

    expect(values(start(shop).context).missing).toEqual([
      { key: 'repos.back.commands.test', owner: 'ana' },
    ]);
  });

  it('gives the values although a tool is missing', async () => {
    const shop = await installed();
    env = withClaude(folder, []);

    const { message, context } = start(shop);

    expect(message).toContain('Superpowers is not installed');
    expect(message).not.toContain('Change a label');
    expect(values(context).triage.minor).toBe('Change a label');
  });

  it('gives a long value complete', async () => {
    const long = `Change ${'a label '.repeat(500)}and nothing else`;
    const shop = await installed(edited('Change a label', long));

    expect(values(start(shop).context).triage.minor).toBe(long);
  });

  it('names the file instead of a part when Claude Code would cut the values', async () => {
    const long = 'a label '.repeat(1300).trim();
    const shop = await installed(edited('Change a label', long));

    const { context } = start(shop);

    expect(context.length).toBeLessThan(1000);
    expect(context).toContain('too long');
    expect(context).toContain(join(shop, '.guild', 'profile.yaml'));
    expect(context).not.toContain('a label');
  });

  it('adds little text of its own', async () => {
    const shop = await installed();

    const { context } = start(shop);

    expect(context.length - JSON.stringify(values(context)).length).toBeLessThan(700);
  });
});
