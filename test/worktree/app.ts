import { createServer, type Server } from 'node:net';
import { join } from 'node:path';
import { commitAll, git, write } from '../install/project.js';
import { shopWith, type Values } from './project.js';

/** An application of two processes. The server ignores the request to stop, as some do. */
const SERVER = `const [first, second] = process.argv.slice(2);
process.on('SIGTERM', () => {});
if (require('node:fs').existsSync('needs-settings') && !require('node:fs').existsSync('settings.local')) {
  console.error('settings.local is missing');
  process.exit(2);
}
const answer = (request, response) => response.end(JSON.stringify({
  first, second, web: process.env.WEB_PORT, api: process.env.API_PORT, worktree: process.env.GUILD_WORKTREE,
}));
for (const port of [first, second].filter(Boolean)) {
  require('node:http').createServer(answer).listen(Number(port), '127.0.0.1');
}
console.log('the application starts');
`;
const PARENT = `const { spawn } = require('node:child_process');
const child = spawn(process.execPath, ['server.cjs', ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 1));
`;

export interface Ports {
  web: number;
  api: number;
}

/** Numbers below those that the systems give to other programs, and far from the ones of another test. */
export function somePorts(): Ports {
  const web = 10_000 + 20 * Math.floor(Math.random() * 1000);
  return { web, api: web + 1 };
}

/** A project with an application that uses two ports, one as an argument and both as variables. */
export function appWith(folder: string, { web, api }: Ports, values: Values = {}): string {
  const { shop } = shopWith(folder, {
    prepare: '{ run: node prepare.cjs }',
    ports: `[{ name: WEB_PORT, port: ${web} }, { name: API_PORT, port: ${api} }]`,
    start: `{ run: 'node parent.cjs {WEB_PORT} {API_PORT}' }`,
    test: '{ run: node test.cjs }',
    ...values,
  });
  write(join(shop, 'server.cjs'), SERVER);
  write(join(shop, 'parent.cjs'), PARENT);
  write(join(shop, 'prepare.cjs'), "require('node:fs').writeFileSync('prepared.txt', '')\n");
  write(join(shop, 'test.cjs'), "if (!require('node:fs').existsSync('prepared.txt')) process.exit(1)\n");
  share(shop);
  return shop;
}

/** Puts the files of a clone in the main branch of the remote. */
export function share(shop: string): void {
  commitAll(shop);
  git(shop, 'push', '--quiet');
}

/** What the application says in a port, or undefined when nobody answers. */
export async function ask(port: number): Promise<Record<string, string> | undefined> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}`, { headers: { connection: 'close' } });
    return (await response.json()) as Record<string, string>;
  } catch {
    return undefined;
  }
}

export async function until<T>(read: () => Promise<T | undefined> | T | undefined, what: string): Promise<T> {
  for (const limit = Date.now() + 15_000; Date.now() < limit; ) {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`it did not happen: ${what}`);
}

/** Another program that uses a port. */
export function occupy(port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer((socket) => socket.destroy());
    server.on('error', reject).listen(port, '127.0.0.1', () => resolve(server));
  });
}
