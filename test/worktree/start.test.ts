import { spawn, type ChildProcess } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stopTree } from '../../src/worktree/processes.js';
import { addWorktree } from '../../src/worktree/add.js';
import { git, temporaryFolder } from '../install/project.js';
import { appWith, ask, somePorts, until, type Ports } from './app.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let ports: Ports;
let running: ChildProcess[];

beforeEach(() => {
  folder = temporaryFolder();
  ports = somePorts();
  running = [];
});

afterEach(async () => {
  await Promise.all(running.map((child) => stopTree(child, 0)));
  rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

interface Started {
  child: ChildProcess;
  text: () => string;
  code: Promise<number | null>;
}

function start(cwd: string): Started {
  const child = spawn(process.execPath, [bin, 'start'], { cwd, detached: process.platform !== 'win32' });
  running.push(child);
  let text = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (part: string) => {
      text += part;
    });
  }
  return { child, text: () => text, code: new Promise((resolve) => child.on('exit', resolve)) };
}

const silent = { out: () => {}, err: () => {} };

describe('guild start', () => {
  it('starts the main checkout and a worktree at the same time, each one in its ports', async () => {
    const shop = appWith(folder, ports);
    await addWorktree(shop, 'task/t-1', silent);

    const main = start(shop);
    const task = start(join(shop, '.claude/worktrees/t-1'));

    const [web, api] = [String(ports.web), String(ports.api)];
    expect(await until(() => ask(ports.web), 'main')).toEqual({ first: web, second: api, web, api, worktree: '0' });
    // The first number would give the port of the main checkout to the web part.
    const [web2, api2] = [String(ports.web + 2), String(ports.api + 2)];
    const answer = await until(() => ask(ports.api + 2), 'worktree');
    expect(answer).toEqual({ first: web2, second: api2, web: web2, api: api2, worktree: '2' });
    expect(main.text()).toContain(`WEB_PORT ${web} and API_PORT ${api}`);
    expect(task.text()).toContain(`WEB_PORT ${web2} and API_PORT ${api2}`);
    expect(task.text()).toContain('the application starts');
  });

  it('gives ports to a worktree that Guild did not create', async () => {
    const shop = appWith(folder, ports);
    const other = join(folder, 'other');
    git(shop, 'worktree', 'add', '--quiet', '-b', 'mine', other);

    start(other);

    expect(await until(() => ask(ports.web + 2), 'worktree')).toMatchObject({ worktree: '2' });
  });

  it('ends with the code of the application', async () => {
    const shop = appWith(folder, ports, { start: `{ run: node -e "process.exit(7)" }` });

    expect(await start(shop).code).toBe(7);
  });

  it('says why a repository has no application', async () => {
    const shop = appWith(folder, ports, { start: '{ notApplicable: It is a library }' });

    const { code, text } = start(shop);

    expect(await code).toBe(0);
    expect(text()).toContain('It is a library');
  });

  it('says that nobody has answered how the application starts', async () => {
    const shop = appWith(folder, ports, { start: 'null' });

    const { code, text } = start(shop);

    expect(await code).toBe(1);
    expect(text()).toContain('/guild-setup');
  });
});
