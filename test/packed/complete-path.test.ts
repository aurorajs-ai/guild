// Follows the path of a team with the packed file of npm and with real Claude Code sessions. It needs the
// `claude` command and the network, so `npm test` leaves it out. Run it with `npm run test:packed`.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SUPERPOWERS, withClaude } from '../check/project.js';
import { commitAll, git, read, repository, temporaryFolder, write } from '../install/project.js';

const PACKAGE = fileURLToPath(new URL('../..', import.meta.url));
const TEMPLATES = join(PACKAGE, 'templates');
const SKILLS = readdirSync(join(TEMPLATES, 'skills'));
/** The files that Guild installs in every repository, with their place there. */
const FILES = Object.entries({ guild: '.guild', skills: '.claude/skills' }).flatMap(([from, to]) =>
  readdirSync(join(TEMPLATES, from), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(relative(join(TEMPLATES, from), entry.parentPath), entry.name))
    .map((file) => ({ template: join(TEMPLATES, from, file), place: join(to, file) })),
);

let folder: string;
let tarball: string;

beforeAll(() => {
  folder = temporaryFolder();
  run(PACKAGE, `npm pack --pack-destination "${folder}"`);
  tarball = join(folder, readdirSync(folder).find((name) => name.endsWith('.tgz')) ?? '');
});

afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

/** Runs a command as a developer writes it. On Windows only a shell can start npm and claude. */
function run(cwd: string, command: string, env = process.env) {
  const result = spawnSync(command, { cwd, env, encoding: 'utf8', input: '', shell: true });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function done(cwd: string, command: string, env?: NodeJS.ProcessEnv): string {
  const { status, stdout, stderr } = run(cwd, command, env);
  expect(status, `${command}\n${stdout}\n${stderr}`).toBe(0);
  return stdout;
}

const install = (cwd: string) => done(cwd, `npm install --save-dev --no-audit --no-fund "${tarball}"`);

/** Answers every missing value with the installed package. */
function completeProfile(root: string): void {
  const bin = join(root, 'node_modules/@aurorajs.dev/guild/dist/bin.js');
  const profile = (...args: string[]): string => {
    const result = spawnSync(process.execPath, [bin, 'profile', ...args], { cwd: root, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
    return result.stdout;
  };
  const next = () => JSON.parse(profile('next')).value as { key: string; answer: string } | null;

  for (let value = next(); value; value = next()) {
    if (value.key.endsWith('commands.test')) profile('verify', value.key, 'node --version');
    else if (/\.(commands|worktree)\./.test(value.key)) profile('skip', value.key, 'Not needed');
    else if (value.answer.includes('--none')) profile('set', value.key, '--none');
    else profile('set', value.key, 'main');
  }
}

/** Opens a real session and returns its skills, and the messages and the context of its hooks. */
function session(cwd: string): { skills: string[]; messages: string[]; context: string } {
  // An empty configuration keeps the login, the plugins and the hooks of the developer out. Claude Code
  // runs the hook and lists the skills before it asks for a login, so no model is called.
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CLAUDE_CONFIG_DIR: mkdtempSync(join(tmpdir(), 'guild config ')),
  };
  for (const name of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN']) {
    delete env[name];
  }
  delete env.CLAUDECODE;
  delete env.CLAUDE_PROJECT_DIR;
  const options = '--output-format stream-json --verbose --include-hook-events';
  const { stdout } = run(cwd, `claude -p hi ${options}`, env);
  rmSync(env.CLAUDE_CONFIG_DIR ?? '', { recursive: true, force: true, maxRetries: 5 });

  const events = stdout.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line));
  const answers = events
    .filter(({ subtype, stdout: text }) => subtype === 'hook_response' && text)
    .map(({ stdout: text }) => JSON.parse(text));
  return {
    skills: events.find(({ subtype }) => subtype === 'init')?.skills ?? [],
    messages: answers.map(({ systemMessage }) => systemMessage),
    context: answers.map(({ hookSpecificOutput }) => hookSpecificOutput?.additionalContext ?? '').join('\n'),
  };
}

describe.each([
  { name: 'one repository', repos: { shop: '.' }, clones: [] },
  {
    name: 'three code repositories',
    repos: { back: './back', front: './front', mobile: './mobile' },
    clones: ['back', 'front', 'mobile'],
  },
])('a project with $name', ({ name, repos, clones }) => {
  let shop: string;
  let env: NodeJS.ProcessEnv;
  const all = () => [shop, ...clones.map((clone) => join(shop, clone))];

  beforeAll(() => {
    shop = repository(join(folder, name));
    for (const clone of clones) repository(join(shop, clone));
    env = withClaude(join(folder, 'tools'), [SUPERPOWERS]);
  });

  it('is installed, completed, checked and updated', () => {
    const answers = join(folder, `${name}.yaml`);
    write(
      answers,
      `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
repos:
${Object.entries(repos).map(([id, path]) => `  - { id: ${id}, path: ${path}, owner: ana }\n`).join('')}`,
    );
    install(shop);
    expect(done(shop, `npx --no guild init --answers "${answers}"`)).toContain('/guild-setup');
    expect(run(shop, 'npx --no guild check', env).status).toBe(1);

    // npx lends its programs to Guild, and the command of a repository must work without them.
    const lent = `repos.${Object.keys(repos)[0]}.commands.test "guild --version"`;
    expect(run(shop, `npx --no guild profile verify ${lent}`).stderr).toContain('could not start');

    completeProfile(shop);
    done(shop, 'npx --no guild identity ana');
    done(shop, 'npx --no guild openspec new change add-cart-total');
    expect(done(shop, 'npx --no guild openspec list')).toContain('add-cart-total');
    const result = JSON.parse(done(shop, 'npx --no guild check --json', env));
    expect(result).toMatchObject({ ready: true, tools: [], missing: [], developer: { id: 'ana' } });
    expect(result.repositories).toEqual(Object.keys(repos).map((id) => ({ id, ready: true })));

    all().forEach(commitAll);
    for (const path of all()) {
      const manifest = JSON.parse(read(path, '.guild/manifest.json'));
      manifest.files.push('.claude/skills/guild-old/SKILL.md');
      write(join(path, '.claude/skills/guild-old/SKILL.md'), 'A skill of an older version');
      write(join(path, '.guild/manifest.json'), JSON.stringify(manifest));
      write(join(path, '.guild/method.md'), 'The method of an older version');
    }
    done(shop, 'npx --no guild update');
    for (const path of all()) {
      expect(git(path, 'status', '--porcelain')).toBe('');
      for (const { template, place } of FILES) expect(read(path, place), place).toBe(read(template));
    }
  });

  it('has the skill and the check in a real session of each repository', () => {
    const [first] = clones;
    if (first) install(join(shop, first));

    for (const path of all()) {
      const { skills, messages, context } = session(path);
      const installed = path === shop || path === join(shop, first ?? '.');

      expect(skills).toEqual(expect.arrayContaining(SKILLS));
      // Only the installed package can read the profile.
      if (installed) expect(context).toContain('developer: ana');
      expect(messages).toEqual([
        expect.stringContaining(installed ? 'Superpowers is not installed' : 'Guild is not installed'),
      ]);
    }
  });
});

describe('the board of a project with one repository', () => {
  it('is shared between two clones and reaches a real session', () => {
    const ana = repository(join(folder, 'ana'));
    const luis = join(folder, 'luis');
    const remote = join(folder, 'remote.git');
    const answers = join(folder, 'board.yaml');
    write(
      answers,
      `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
repos:
  - { id: shop, path: ., owner: ana }
`,
    );
    git(ana, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    install(ana);
    write(join(ana, '.gitignore'), 'node_modules/\n');
    done(ana, `npx --no guild init --answers "${answers}"`);
    completeProfile(ana);
    commitAll(ana);
    git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
    git(ana, 'remote', 'add', 'origin', remote);
    git(ana, 'push', '--quiet', '--set-upstream', 'origin', 'main');
    git(folder, 'clone', '--quiet', remote, luis);
    done(luis, 'npm ci --no-audit --no-fund');
    done(ana, 'npx --no guild identity ana');
    done(luis, 'npx --no guild identity luis');

    // Guild makes the commits of the board with the name of the developer.
    for (const clone of [ana, luis]) {
      git(clone, 'config', 'user.name', 'Guild');
      git(clone, 'config', 'user.email', 'guild@example.com');
    }

    done(ana, 'npx --no guild board run task create "Filter orders"');
    done(ana, 'npx --no guild board run task ask 1 "Does a partly paid order count?"');
    const refused = run(luis, 'npx --no guild board start T-1');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('has an open functional question');
    done(luis, 'npx --no guild board run task answer 1 1 "Yes" --author Marta');
    done(luis, 'npx --no guild board start T-1');

    const task = done(ana, 'npx --no guild board run task view 1 --plain');
    expect(task).toContain('In Progress');
    expect(task).toContain('@luis');
    // As the person sees it, with the line endings of the machine.
    for (const clone of [ana, luis]) expect(done(clone, 'git status --porcelain')).toBe('');

    const { skills, context } = session(luis);
    expect(skills).toEqual(expect.arrayContaining(['guild-task', 'guild-daily']));
    expect(context).toContain('id: T-1');
    expect(context).toContain('title: Filter orders');
  });

  it('keeps a text of several lines', () => {
    const shop = join(folder, 'ana');
    // Claude Code runs its commands with Bash, also on Windows.
    const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
    // On Windows, npx uses cmd.exe, which cuts a command at its first line break.
    const text = `npx --no guild board run task create "Pay orders" -d - --ac "Shows it" <<'EOF'
First line: 100% of "it" & \$HOME, ¿sí?
Second line
EOF
`;
    const { status, stderr } = spawnSync(bash, ['-c', text], { cwd: shop, encoding: 'utf8' });
    expect(status, stderr).toBe(0);

    const task = done(shop, 'npx --no guild board run task view 2 --plain');
    expect(task).toMatch(/First line: 100% of "it" & \\?\$HOME, ¿sí\?\r?\nSecond line/);
    expect(task).toContain('Shows it');
  });
});
