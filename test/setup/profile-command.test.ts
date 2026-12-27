import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, rmSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COMPLETE, project, WITHOUT_BACK_TEST } from '../check/project.js';
import { parseProfile } from '../../src/profile/parse.js';
import { read, temporaryFolder, write } from '../install/project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

/** The answers that `guild init` leaves behind. */
const STRUCTURE = `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
repos:
  - { id: back, path: ./back, owner: luis }
`;

let folder: string;

beforeEach(() => {
  folder = temporaryFolder();
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

function guild(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [bin, 'profile', ...args], { cwd, encoding: 'utf8', input: '' });
}

function done(cwd: string, ...args: string[]): string {
  const result = guild(cwd, ...args);
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  return result.stdout;
}

const next = (cwd: string, ...args: string[]) => JSON.parse(done(cwd, 'next', ...args));
const profile = (shop: string) => parseProfile(read(shop, '.guild/profile.yaml'));

describe('guild profile', () => {
  // It starts about thirty processes, which took 12 seconds on Windows.
  it('completes a profile from start to end, in the order of the interview', { timeout: 60_000 }, async () => {
    const shop = await project(folder, STRUCTURE);
    const answers: Record<string, string[]> = {
      'project.purpose': ['set', 'Sell "spare" parts & more'],
      'project.users': ['set', 'Garages'],
      'project.language': ['set', 'es'],
      'project.terms': ['set', 'SKU=One product = one code', 'RMA=A return'],
      'architecture.summary': ['set', 'One API'],
      'architecture.needsApproval': ['set', 'new module', 'new dependency'],
      'triage.minor': ['set', 'Change a label'],
      'triage.medium': ['set', 'Add a filter'],
      'triage.complex': ['pending', 'luis'],
      'security.surface': ['set', '--none'],
      'repos.back.branch': ['set', 'main'],
      'repos.back.commands.install': ['set', 'npm ci'],
      'repos.back.commands.build': ['skip', 'Interpreted service'],
      'repos.back.commands.test': ['set', 'npm test'],
      'repos.back.commands.format': ['pending', 'ana'],
      'repos.back.worktree.prepare': ['set', 'npm ci'],
      'repos.back.ports': ['set', 'WEB_PORT=4200', 'API_PORT=3000'],
      'repos.back.commands.start': ['set', 'npm start -- --port {WEB_PORT}'],
    };
    const asked: string[] = [];

    for (let { value } = next(shop); value; { value } = next(shop)) {
      asked.push(value.key);
      const [command = '', ...rest] = answers[value.key] ?? [];
      done(shop, command, value.key, ...rest);
    }

    expect(asked).toEqual(Object.keys(answers));
    expect(profile(shop)).toMatchObject({
      project: {
        purpose: 'Sell "spare" parts & more',
        terms: [
          { term: 'SKU', meaning: 'One product = one code' },
          { term: 'RMA', meaning: 'A return' },
        ],
      },
      architecture: { needsApproval: ['new module', 'new dependency'] },
      security: { surface: [] },
      repos: [
        {
          commands: {
            install: { run: 'npm ci' },
            build: { notApplicable: 'Interpreted service' },
            test: { run: 'npm test' },
            start: { run: 'npm start -- --port {WEB_PORT}' },
          },
          worktree: { prepare: { run: 'npm ci' } },
          ports: [
            { name: 'WEB_PORT', port: 4200 },
            { name: 'API_PORT', port: 3000 },
          ],
        },
      ],
      pending: [
        { key: 'triage.complex', owner: 'luis' },
        { key: 'repos.back.commands.format', owner: 'ana' },
      ],
    });
  });

  it('resumes with the first missing value and says how to answer it', async () => {
    const shop = await project(folder, STRUCTURE);
    done(shop, 'set', 'project.purpose', 'Sell');
    done(shop, 'pending', 'project.users', 'luis');
    write(join(shop, 'back/.guild/local.yaml'), 'developer: ana\n');

    expect(next(join(shop, 'back'))).toEqual({
      value: {
        key: 'project.language',
        meaning: 'Language that the team works in',
        owner: 'ana',
        answer: 'npx --no guild profile set project.language "<text>"',
      },
      remaining: 16,
      pending: [
        {
          key: 'project.users',
          meaning: 'People who use the product',
          owner: 'luis',
          answer: 'npx --no guild profile set project.users "<text>"',
        },
      ],
      developer: 'ana',
    });
  });

  it('asks only for the data of one repository', async () => {
    const shop = await project(folder, WITHOUT_BACK_TEST.replace('purpose: Sell, ', ''));

    expect(next(shop, '--repo', 'back')).toMatchObject({
      value: { key: 'repos.back.commands.test', repo: 'back', folder: join(shop, 'back') },
      remaining: 1,
    });
    expect(next(shop, '--repo', 'front')).toMatchObject({ value: null, remaining: 0 });
    expect(guild(shop, 'next', '--repo', 'other').stderr).toContain('"other" is not a repository');
  });

  it('records a library, which has no preparation, no ports and no application', async () => {
    const shop = await project(folder, STRUCTURE);

    done(shop, 'skip', 'repos.back.worktree.prepare', 'Nothing to install');
    done(shop, 'set', 'repos.back.ports', '--none');
    done(shop, 'skip', 'repos.back.commands.start', 'Library');

    expect(profile(shop).repos?.[0]).toMatchObject({
      worktree: { prepare: { notApplicable: 'Nothing to install' } },
      ports: [],
      commands: { start: { notApplicable: 'Library' } },
    });
    expect(JSON.stringify(next(shop, '--repo', 'back'))).not.toMatch(/worktree|ports|start/);
  });

  it('says how to answer the ports and an application, which does not end by itself', async () => {
    const unanswered = COMPLETE.replaceAll('ports: []', 'ports: null').replaceAll(/start: \{[^}]*\}/g, 'start: null');
    const shop = await project(folder, unanswered);

    const { value } = next(shop, '--repo', 'back');
    expect(value).toMatchObject({
      key: 'repos.back.ports',
      answer: 'npx --no guild profile set repos.back.ports "<NAME=number>" "<NAME=number>", or --none',
    });

    done(shop, 'set', 'repos.back.ports', '--none');

    expect(next(shop, '--repo', 'back').value).toMatchObject({
      key: 'repos.back.commands.start',
      answer: 'npx --no guild profile set repos.back.commands.start "<command>"',
    });
  });

  it('replaces an answer', async () => {
    const shop = await project(folder, COMPLETE);

    done(shop, 'set', 'project.purpose', 'Rent');

    expect(profile(shop).project?.purpose).toBe('Rent');
  });

  it.each([
    [['set', 'project.token', 'x'], '"project.token" is not a value of the profile'],
    [['set', 'repos.other.branch', 'x'], '"repos.other.branch" is not a value of the profile'],
    [['set', 'project.lead', 'eva'], '"eva" is not in the team'],
    [['set', 'project.terms', 'SKU'], 'term=meaning'],
    [['set', 'dates', '2027-13-01=Launch'], 'must be a date'],
    [['set', 'project.purpose', 'two', 'words'], 'needs one answer'],
    [['set', 'project.purpose', '--none'], 'needs one answer'],
    [['set', 'security.surface'], '--none'],
    [['set', 'team', 'eva'], 'guild init --answers'],
    [['set', 'repos.back.ports', 'WEB_PORT'], 'NAME=number'],
    [['set', 'repos.back.ports', 'WEB_PORT=http'], 'must be a port number'],
    [['verify', 'repos.back.commands.start', 'npm start'], 'does not end by itself'],
    [['skip', 'project.purpose', 'no'], 'is not a command'],
    [['skip', 'repos.back.commands.build'], 'Usage: guild profile skip'],
    [['pending', 'triage.minor', 'eva'], '"eva" is not in the team'],
    [['pending', 'triage.minor'], 'Usage: guild profile pending'],
    [['other'], 'guild profile next'],
    [[], 'guild profile next'],
  ])('refuses %j and leaves the profile as it was', async (args, message) => {
    const shop = await project(folder, STRUCTURE);
    const before = read(shop, '.guild/profile.yaml');

    const result = guild(shop, ...args);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
    expect(read(shop, '.guild/profile.yaml')).toBe(before);
  });
});

describe('guild profile verify', () => {
  const KEY = 'repos.back.commands.test';
  const today = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);
  const test = (shop: string) => profile(shop).repos?.find(({ id }) => id === 'back')?.commands?.test;

  /** Creates a program in the repository, so its command only works in that folder. */
  async function withProgram(code: string): Promise<string> {
    const shop = await project(folder, WITHOUT_BACK_TEST);
    write(join(shop, 'back/check.cjs'), code);
    return shop;
  }

  it('records a command that passes in its repository', async () => {
    const shop = await withProgram('console.log("all good")');

    const output = done(shop, 'verify', KEY, 'node check.cjs');

    expect(output).toContain('all good');
    expect(test(shop)).toEqual({ run: 'node check.cjs', verified: today });
  });

  it('records a command that starts and fails, and shows the failure', async () => {
    const shop = await withProgram('console.error("2 tests failed"); process.exit(1)');

    const result = guild(shop, 'verify', KEY, 'node check.cjs');

    expect(result.status).toBe(0);
    expect(result.stderr).toContain('2 tests failed');
    expect(result.stdout).toContain('exit code 1');
    expect(test(shop)).toEqual({ run: 'node check.cjs', verified: today });
  });

  it.each(['guild-no-such-program', 'guild-no-such-program --all', 'node check.cjs && guild-no-such-program'])(
    'does not record "%s", which cannot start',
    async (command) => {
      const shop = await withProgram('');

      const result = guild(shop, 'verify', KEY, command);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('could not start');
      expect(test(shop)).toBeUndefined();
    },
  );

  it('does not lend it the programs and the options that npx gives to Guild', async () => {
    const shop = await withProgram(
      'const { npm_config_yes, npm_config_local_prefix } = process.env;' +
        'console.log(JSON.stringify({ npm_config_yes, npm_config_local_prefix }))',
    );
    const lent = join(shop, 'node_modules/.bin');
    write(join(lent, 'guild-lent'), '#!/bin/sh\n');
    chmodSync(join(lent, 'guild-lent'), 0o755);
    write(join(lent, 'guild-lent.cmd'), '@exit /b 0\r\n');
    const name = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
    const env = {
      ...process.env,
      [name]: `${lent}${delimiter}${process.env[name]}`,
      npm_config_yes: '',
      npm_config_local_prefix: shop,
    };
    const verify = (command: string) =>
      spawnSync(process.execPath, [bin, 'profile', 'verify', KEY, command], {
        cwd: shop,
        env,
        encoding: 'utf8',
      });

    const missing = verify('guild-lent');

    expect(missing.stderr).toContain('could not start');
    expect(missing.status).toBe(1);
    expect(verify('node check.cjs').stdout).toContain('{}');
  });

  it('checks the recorded command again and removes a date that is no longer true', async () => {
    const shop = await withProgram('');
    done(shop, 'verify', KEY, 'node check.cjs');
    done(shop, 'verify', KEY);
    expect(test(shop)).toEqual({ run: 'node check.cjs', verified: today });

    const file = join(shop, '.guild/profile.yaml');
    write(file, read(file).replace('node check.cjs', 'guild-no-such-program'));

    expect(guild(shop, 'verify', KEY).status).toBe(1);
    expect(test(shop)).toEqual({ run: 'guild-no-such-program' });
  });

  it('needs a command and a cloned repository', async () => {
    const shop = await project(folder, WITHOUT_BACK_TEST);

    expect(guild(shop, 'verify', KEY).stderr).toContain('has no command');
    expect(guild(shop, 'verify', 'project.name', 'node').stderr).toContain('is not a command');

    rmSync(join(shop, 'back'), { recursive: true, force: true });
    expect(guild(shop, 'verify', KEY, 'node --version').stderr).toContain('back is not cloned');
    expect(existsSync(join(shop, 'back'))).toBe(false);
  });
});

it('installs the skill that holds the interview', async () => {
  const shop = await project(folder, STRUCTURE);

  for (const repository of [shop, join(shop, 'back')]) {
    const skill = read(repository, '.claude/skills/guild-setup/SKILL.md');
    expect(skill).toContain('name: guild-setup');
    // Without --no, npx downloads and runs another package called "guild" when this one is not installed.
    expect(skill).not.toContain('npx guild');
  }
});
