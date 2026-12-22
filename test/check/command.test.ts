import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { read, temporaryFolder, write } from '../install/project.js';
import { COMPLETE, project, SUPERPOWERS, withClaude, WITHOUT_BACK_TEST } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let env: NodeJS.ProcessEnv;

beforeEach(() => {
  folder = temporaryFolder();
  env = withClaude(folder, [SUPERPOWERS]);
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

function guild(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [bin, ...args], { cwd, env, encoding: 'utf8', input: '' });
}

describe('guild check', () => {
  it('succeeds in a complete project', async () => {
    const shop = await project(folder, COMPLETE);

    const result = guild(shop, 'check');

    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('back: ready');
    expect(result.stdout).toContain('front: ready');
    expect(result.status).toBe(0);
  });

  it('shows a missing value with its meaning, its person and the command that resolves it', async () => {
    const pending = 'pending:\n  - { key: repos.back.commands.test, owner: luis }\n';
    const shop = await project(folder, WITHOUT_BACK_TEST + pending);

    const result = guild(shop, 'check');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      '  repos.back.commands.test: Command that runs the tests\n    @luis: /guild-setup back\n',
    );
    expect(result.stdout).toContain('back: not ready');
    expect(result.stdout).toContain('front: ready');
  });

  it('answers for one repository as JSON', async () => {
    const shop = await project(folder, WITHOUT_BACK_TEST);

    const front = guild(shop, 'check', '--repo', 'front', '--json');
    const back = guild(shop, 'check', '--repo', 'back', '--json');

    expect(front.status).toBe(0);
    expect(JSON.parse(front.stdout)).toEqual({
      ready: true,
      repositories: [{ id: 'front', ready: true }],
      tools: [],
      missing: [],
      developer: { known: false },
      team: ['ana', 'luis'],
    });
    expect(back.status).toBe(1);
    expect(JSON.parse(back.stdout)).toMatchObject({
      ready: false,
      repositories: [{ id: 'back', ready: false }],
      missing: [
        {
          key: 'repos.back.commands.test',
          repo: 'back',
          owner: 'ana',
          command: '/guild-setup back',
        },
      ],
    });
  });

  it('has no ready repository when a value of the project is missing', async () => {
    const shop = await project(folder, COMPLETE.replace('security: { surface: [] }\n', ''));

    const result = guild(shop, 'check', '--json');

    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      repositories: [
        { id: 'back', ready: false },
        { id: 'front', ready: false },
      ],
      missing: [{ key: 'security.surface', command: '/guild-setup' }],
    });
  });

  it('has no ready repository when a tool is not available', async () => {
    const shop = await project(folder, COMPLETE);
    env = withClaude(folder, [{ ...SUPERPOWERS, enabled: false }]);

    const result = guild(shop, 'check');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      '  Superpowers is installed but not enabled\n    claude plugin enable superpowers@claude-plugins-official\n',
    );
    expect(result.stdout).toContain('front: not ready');
  });

  it('shows the minimum version of Claude Code', async () => {
    const shop = await project(folder, COMPLETE);
    env = withClaude(folder, [SUPERPOWERS], '2.1.100');

    const result = guild(shop, 'check');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Claude Code is 2.1.100 and Guild needs 2.1.139 or later');
    expect(result.stdout).toContain('claude update');
  });

  it('reports a clone with another version of Guild, which does not affect the others', async () => {
    const shop = await project(folder, COMPLETE);
    const manifest = JSON.parse(read(shop, 'back/package.json'));
    manifest.devDependencies['@aurorajs.dev/guild'] = '0.0.1';
    write(join(shop, 'back/package.json'), JSON.stringify(manifest));

    const all = guild(shop, 'check');

    expect(all.status).toBe(1);
    expect(all.stdout).toContain('back has Guild 0.0.1 and the repository of the profile has 0.0.0');
    expect(all.stdout).toContain('npx guild update');
    expect(guild(shop, 'check', '--repo', 'front').status).toBe(0);
  });

  it('uses the profile of the coordination repository inside a clone', async () => {
    const shop = await project(folder, WITHOUT_BACK_TEST);

    const result = guild(join(shop, 'front'), 'check');

    expect(result.stdout).toContain('repos.back.commands.test');
  });

  it('refuses a repository that is not in the profile', async () => {
    const shop = await project(folder, COMPLETE);

    const result = guild(shop, 'check', '--repo', 'other');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('"other" is not a repository of the project: back, front');
  });
});

describe('guild identity', () => {
  it('is suggested by the check until the clone has a developer of the team', async () => {
    const shop = await project(folder, COMPLETE);

    expect(guild(shop, 'check').stdout).toContain('npx guild identity <ana|luis>');
    write(join(shop, '.guild/local.yaml'), 'developer: eva\n');
    expect(guild(shop, 'check').stdout).toContain('"eva" is not in the team');

    const result = guild(shop, 'identity', 'ana');

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const { stdout } = guild(shop, 'check');
    expect(stdout).toContain('@ana');
    expect(stdout).not.toContain('guild identity');
  });

  it('fails without one identifier', async () => {
    const shop = await project(folder, COMPLETE);

    const result = guild(shop, 'identity');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('guild identity <id>');
  });
});
