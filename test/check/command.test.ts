import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commitAll, git, read, repository, temporaryFolder, write } from '../install/project.js';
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
      board: { problems: [], notes: [] },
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

  const ONE = COMPLETE.replace(/ {2}- \{ id: front.*\n/, '').replace('id: back, path: ./back', 'id: shop, path: .');

  // The first start of `gh` on a Windows machine of GitHub takes about six seconds.
  const SLOW = { timeout: 20_000 };

  it('is not ready without a status of the board', SLOW, async () => {
    const shop = await project(folder, ONE);
    write(join(shop, 'backlog.config.yml'), read(shop, 'backlog.config.yml').replace('"Queued", ', ''));

    const result = guild(shop, 'check');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('shop: not ready');
  });

  it('asks GitHub for the protection, but not when a session starts', SLOW, async () => {
    const shop = await project(folder, ONE);
    // The `claude` of the test and this `gh` are in the same folder of programs.
    const program = join(folder, 'bin/gh.mjs');
    write(program, `import { writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(join(folder, 'asked'))}, '');
console.log('{"protected":true}');
`);
    write(join(folder, 'bin/gh.cmd'), `@"${process.execPath}" "${program}" %*\r\n`);
    write(join(folder, 'bin/gh'), `#!/bin/sh\nexec "${process.execPath}" "${program}" "$@"\n`);
    chmodSync(join(folder, 'bin/gh'), 0o755);

    guild(shop, 'session-start');
    expect(existsSync(join(folder, 'asked'))).toBe(false);

    // Windows does not start a `.cmd` without a shell, and there `gh` is an `.exe`.
    const ready = guild(shop, 'check');
    expect(ready.status).toBe(0);
    if (process.platform !== 'win32') expect(ready.stdout).toContain('main is protected');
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
    expect(all.stdout).toContain('npx --no guild update');
    expect(guild(shop, 'check', '--repo', 'front').status).toBe(0);
  });

  it('has no ready repository without the files of Guild', async () => {
    const shop = await project(folder, COMPLETE);
    rmSync(join(shop, 'back'), { recursive: true, force: true });
    repository(join(shop, 'back'));

    const result = guild(shop, 'check');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`Guild is not installed in back\n    npx --no guild init (in ${shop})\n`);
    expect(result.stdout).toContain('back: not ready');
    expect(result.stdout).toContain('front: ready');
  });

  it('has no ready repository that is not on this machine', async () => {
    const shop = await project(folder, COMPLETE);
    rmSync(join(shop, 'back'), { recursive: true, force: true });

    const result = guild(shop, 'check');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`back is not on this machine. Clone it at ${join(shop, 'back')}`);
    expect(result.stdout).toContain('back: not ready');
    expect(guild(shop, 'check', '--repo', 'front').status).toBe(0);
  });

  it('finds the clones from a worktree of the coordination repository', async () => {
    const shop = await project(folder, COMPLETE);
    commitAll(shop);
    git(shop, 'worktree', 'add', '--quiet', join(folder, 'task'));

    const result = guild(join(folder, 'task'), 'check');

    expect(result.stdout).toContain('back: ready');
    expect(result.status).toBe(0);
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

    expect(guild(shop, 'check').stdout).toContain('npx --no guild identity <ana|luis>');
    write(join(shop, '.guild/local.yaml'), 'developer: eva\n');
    expect(guild(shop, 'check').stdout).toContain('"eva" is not in the team');

    const result = guild(shop, 'identity', 'ana');

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const { stdout } = guild(shop, 'check');
    expect(stdout).toContain('@ana');
    expect(stdout).not.toContain('guild identity');
  });

  it('leaves out a clone without Guild, where Git would see the file', async () => {
    const shop = await project(folder, COMPLETE);
    rmSync(join(shop, 'back'), { recursive: true, force: true });
    const back = repository(join(shop, 'back'));

    const result = guild(shop, 'identity', 'ana');

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`${back} has no Guild files, so the identity was not recorded there`);
    expect(git(back, 'status', '--porcelain')).toBe('');
    expect(read(shop, 'front/.guild/local.yaml')).toBe('developer: ana\n');
  });

  it('fails without one identifier', async () => {
    const shop = await project(folder, COMPLETE);

    const result = guild(shop, 'identity');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('guild identity <id>');
  });
});
