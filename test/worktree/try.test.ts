import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tryWorktree } from '../../src/worktree/try.js';
import { git, temporaryFolder, write } from '../install/project.js';
import { appWith, ask, occupy, share, somePorts, until, type Ports } from './app.js';
import type { Values } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let shop: string;
let ports: Ports;
let text: string;

beforeEach(() => {
  folder = temporaryFolder();
  ports = somePorts();
  text = '';
});

afterEach(() => rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));

const start = (values?: Values): void => {
  shop = appWith(folder, ports, values);
};
const collect = (part: string): void => {
  text += part;
};
const attempt = (limit = 15_000): Promise<number> =>
  tryWorktree(shop, { out: collect, err: collect }, { limit, grace: 300 });

/** The API never answers in its port, so the trial still waits when something interrupts it. */
const waiting = (): Values => ({ start: `{ run: 'node parent.cjs {WEB_PORT}' }` });

/** Nothing of the trial is left: folder, record of Git, branch and server. */
async function expectNothingLeft(): Promise<void> {
  const place = join(shop, '.claude/worktrees');
  expect(existsSync(place) ? readdirSync(place) : []).toEqual([]);
  expect(git(shop, 'worktree', 'list', '--porcelain').match(/^worktree /gm)).toHaveLength(1);
  expect(git(shop, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').trim()).toBe('main');
  expect(await ask(ports.web + 2)).toBeUndefined();
  expect(await ask(ports.api + 2)).toBeUndefined();
}

describe('guild worktree try', { timeout: 60_000 }, () => {
  it('proves the preparation, the tests and the start, and leaves nothing behind', async () => {
    start();
    write(join(shop, 'app.js'), 'unfinished\n');

    expect(await attempt()).toBe(0);

    expect(text).toMatch(/ok {4}preparation \(\d+ s\)/);
    expect(text).toMatch(/ok {4}tests \(\d+ s\)/);
    expect(text).toMatch(/ok {4}start \(\d+ s\)/);
    expect(text).toContain(`: WEB_PORT ${ports.web + 2} and API_PORT ${ports.api + 2}\n`);
    expect(git(shop, 'status', '--porcelain').trim()).toBe('M app.js');
    await expectNothingLeft();
  });

  it('shows the output of an application that needs a local file', async () => {
    start();
    write(join(shop, 'needs-settings'), '');
    share(shop);
    write(join(shop, 'settings.local'), 'secret');

    expect(await attempt()).toBe(1);

    expect(text).toMatch(/fail {2}start: it ended with exit code 2/);
    expect(text).toContain('settings.local is missing');
    await expectNothingLeft();

    write(join(shop, '.worktreeinclude'), '*.local\n');
    text = '';
    expect(await attempt()).toBe(0);
    expect(text).not.toContain('secret');
  });

  it('says which port did not answer', async () => {
    const fixed = ports.web + 10;
    start({ start: `{ run: 'node parent.cjs {WEB_PORT} ${fixed}' }` });

    expect(await attempt(2_000)).toBe(1);

    expect(text).toContain(`fail  start: API_PORT ${ports.api + 2} did not answer in 2 s`);
    expect(text).not.toContain(`WEB_PORT ${ports.web + 2} did not answer`);
    expect(text).toContain('the application starts');
    expect(await ask(fixed)).toBeUndefined();
    await expectNothingLeft();
  });

  it('does not take another program for the application', async () => {
    start();
    const other = await occupy(ports.web + 2);

    expect(await attempt()).toBe(1);
    await new Promise((resolve) => other.close(resolve));

    expect(text).toMatch(new RegExp(`fail {2}start: another program uses WEB_PORT ${ports.web + 2}`));
    await expectNothingLeft();
  });

  it('stops after a preparation that fails', async () => {
    start({ prepare: `{ run: node -e "console.log('no space left');process.exit(4)" }` });

    expect(await attempt()).toBe(1);

    expect(text).toContain('no space left');
    expect(text).toMatch(/fail {2}preparation/);
    expect(text).not.toMatch(/tests|the application starts/);
    await expectNothingLeft();
  });

  it('starts the application also when the tests fail', async () => {
    start({ test: `{ run: node -e "console.log('1 test failed');process.exit(1)" }` });

    expect(await attempt()).toBe(1);

    expect(text).toContain('1 test failed');
    expect(text).toMatch(/fail {2}tests: it ended with exit code 1/);
    expect(text).toMatch(/ok {4}start/);
    await expectNothingLeft();
  });

  it('says what it did not prove', async () => {
    start({ prepare: '{ notApplicable: Nothing to install }', start: '{ notApplicable: Library }', test: 'null' });

    expect(await attempt()).toBe(0);

    expect(text).toContain('skip  preparation: Nothing to install');
    expect(text).toContain('skip  tests: nobody has said the command');
    expect(text).toContain('skip  start: Library');
  });

  it('proves that an application without ports keeps working', async () => {
    start({ ports: '[]', start: '{ run: node parent.cjs }' });
    expect(await attempt()).toBe(1);
    expect(text).toMatch(/fail {2}start: it ended with exit code 0/);

    write(join(shop, 'server.cjs'), 'setInterval(() => {}, 1000)');
    share(shop);
    expect(await attempt()).toBe(0);
  });

  it.each(['preparation', 'start'])('leaves nothing when the person interrupts the %s', async (step) => {
    start(step === 'start' ? waiting() : { prepare: '{ run: node slow.cjs }' });
    write(join(shop, 'slow.cjs'), "require('node:fs').writeFileSync('started.local', '');setInterval(() => {}, 1000)");
    share(shop);
    const listeners = process.listenerCount('SIGINT');
    const place = join(shop, '.claude/worktrees');
    const hasStarted = (): boolean =>
      existsSync(place) && readdirSync(place).some((name) => existsSync(join(place, name, 'started.local')));

    const result = attempt();
    if (step === 'start') await until(() => ask(ports.web + 2), step);
    else await until(() => hasStarted() || undefined, step);
    process.emit('SIGINT');

    expect(await result).toBe(130);
    expect(text).toContain('interrupted');
    await expectNothingLeft();
    expect(process.listenerCount('SIGINT')).toBe(listeners);
  });

  it.runIf(process.platform !== 'win32')('leaves nothing when another program ends the command', async () => {
    start(waiting());
    const child = spawn(process.execPath, [bin, 'worktree', 'try'], { cwd: shop, stdio: 'ignore' });
    const code = new Promise((resolve) => child.on('exit', resolve));
    await until(() => ask(ports.web + 2), 'start');

    child.kill('SIGTERM');

    expect(await code).toBe(130);
    await expectNothingLeft();
  });

  it('removes what is left of a trial whose process was killed', async () => {
    start();
    const { pid } = spawnSync(process.execPath, ['--version']);
    const left = `guild-try-${pid}`;
    git(shop, 'worktree', 'add', '--quiet', '-b', left, join(shop, '.claude/worktrees', left));
    git(shop, 'branch', 'guild-try-mine');

    expect(await attempt()).toBe(0);

    git(shop, 'branch', '-D', 'guild-try-mine');
    await expectNothingLeft();
  });
});
