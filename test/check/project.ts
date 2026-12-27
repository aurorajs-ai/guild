import { chmodSync, mkdirSync, symlinkSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { init } from '../../src/install/init.js';
import { repository, write } from '../install/project.js';

const NONE = '{ notApplicable: none }';
const COMMANDS =
  `{ install: { run: a }, build: { run: b }, test: { run: c }, format: { run: d }, start: ${NONE} }, ` +
  `worktree: { prepare: ${NONE} }, ports: []`;

/** A profile of two repositories with every mandatory value. */
export const COMPLETE = `schema: 1
project: { name: shop, purpose: Sell, users: Garages, language: es, terms: [], lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
host: github
repos:
  - { id: back, path: ./back, branch: main, owner: ana, commands: ${COMMANDS} }
  - { id: front, path: ./front, branch: main, owner: luis, commands: ${COMMANDS} }
architecture: { summary: One API, needsApproval: [] }
triage: { minor: a, medium: b, complex: c }
security: { surface: [] }
`;

/** The same profile without the test command of `back`, whose person is ana. */
export const WITHOUT_BACK_TEST = COMPLETE.replace('test: { run: c }, ', '');

/** Installs Guild in a coordination repository and in its clones `back` and `front`. */
export async function project(folder: string, profile: string): Promise<string> {
  const shop = repository(join(folder, 'shop'));
  repository(join(shop, 'back'));
  repository(join(shop, 'front'));
  await init(shop, { answers: profile });
  return shop;
}

/** Makes this package the one installed in a repository, as `npm install` would. */
export function installGuild(repo: string): void {
  const place = join(repo, 'node_modules', '@aurorajs.dev', 'guild');
  mkdirSync(dirname(place), { recursive: true });
  // A junction needs no permission on Windows, and other systems ignore the type.
  symlinkSync(fileURLToPath(new URL('../..', import.meta.url)), place, 'junction');
}

/** Creates a `claude` command with these answers and returns the environment that finds it first. */
export function withClaude(folder: string, plugins: unknown[], version = '2.1.356'): NodeJS.ProcessEnv {
  const bin = join(folder, 'bin');
  const program = join(bin, 'claude.mjs');
  write(
    program,
    `console.log(process.argv[2] === '--version' ? '${version} (Claude Code)' : ${JSON.stringify(JSON.stringify(plugins))});\n`,
  );
  write(join(bin, 'claude.cmd'), `@"${process.execPath}" "${program}" %*\r\n`);
  write(join(bin, 'claude'), `#!/bin/sh\nexec "${process.execPath}" "${program}" "$@"\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  // Windows accepts any case in the name, and two names at once would be ambiguous.
  const name = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...process.env, [name]: `${bin}${delimiter}${process.env[name]}` };
}

export const SUPERPOWERS = {
  id: 'superpowers@claude-plugins-official',
  version: '7.0.2',
  scope: 'user',
  enabled: true,
};
