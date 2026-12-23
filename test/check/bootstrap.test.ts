import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installCommand } from '../../src/check/tools.js';
import { commitAll, git, temporaryFolder, write } from '../install/project.js';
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
function session(cwd: string, checkout = cwd): string | undefined {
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
  if (result.stdout === '') return undefined;
  const { systemMessage, hookSpecificOutput } = JSON.parse(result.stdout);
  expect(hookSpecificOutput).toEqual({
    hookEventName: 'SessionStart',
    additionalContext: systemMessage,
  });
  return systemMessage;
}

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

  it('says it in a new worktree although the main checkout has them', async () => {
    const shop = await project(folder, COMPLETE);
    installGuild(shop);
    commitAll(shop);
    const task = join(shop, '.claude', 'worktrees', 'task');
    git(shop, 'worktree', 'add', '--quiet', task);

    // Claude Code can start the file of the main checkout for a session of the worktree.
    expect(session(task, shop)).toContain('Guild is not installed');
  });
});

describe('session start with the packages', () => {
  async function installed(profile: string): Promise<string> {
    const shop = await project(folder, profile);
    installGuild(shop);
    return shop;
  }

  it('says nothing when everything is available', async () => {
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

    expect(session(shop)).toContain('2:1 token: unknown key');
  });
});
