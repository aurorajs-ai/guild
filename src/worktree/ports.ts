import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '../board/folder.js';
import { withLock } from '../lock.js';
import type { Port } from '../profile/parse.js';

const FILE = 'guild-number';

/**
 * Number of a checkout, which Guild adds to each port of the profile: 0 in the main one, and in a worktree the first
 * one whose ports no other checkout has. Git keeps it with the data of the worktree, so it disappears with it.
 */
export function numberOf(checkout: string, ports: readonly Port[]): number {
  const own = gitFolder(checkout, '--absolute-git-dir');
  const common = gitFolder(checkout, '--git-common-dir');
  if (own === common) return 0;
  const file = join(own, FILE);
  return withLock({ lock: join(common, 'guild-ports.lock'), use: 'choosing the ports of a worktree' }, () => {
    const recorded = read(file);
    if (recorded !== undefined) return recorded;
    const number = freeNumber(ports, [0, ...numbersIn(join(common, 'worktrees'))]);
    writeFileSync(file, String(number));
    return number;
  });
}

/** The ports of a checkout. */
export function portsOf(number: number, ports: readonly Port[]): Port[] {
  return ports.map(({ name, port }) => ({ name, port: port + number }));
}

export function listOf(ports: readonly Port[]): string {
  return ports.map(({ name, port }) => `${name} ${port}`).join(' and ');
}

export function gitFolder(checkout: string, which: string): string {
  return git(checkout, 'rev-parse', '--path-format=absolute', which).trim();
}

function freeNumber(ports: readonly Port[], others: readonly number[]): number {
  const taken = new Set(others.flatMap((other) => ports.map(({ port }) => port + other)));
  for (let number = 1; ; number += 1) {
    const last = ports.find(({ port }) => port + number > 65_535);
    if (last) throw new Error(`There is no free port for ${last.name} after ${last.port}. Choose a smaller one`);
    if (!others.includes(number) && !ports.some(({ port }) => taken.has(port + number))) return number;
  }
}

function numbersIn(worktrees: string): number[] {
  if (!existsSync(worktrees)) return [];
  return readdirSync(worktrees).flatMap((name) => read(join(worktrees, name, FILE)) ?? []);
}

function read(file: string): number | undefined {
  return existsSync(file) ? Number(readFileSync(file, 'utf8')) : undefined;
}
