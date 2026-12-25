import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { programOf } from './package.js';

/** Runs the OpenSpec version that Guild fixes and returns its exit code. */
export function runOpenSpec(args: readonly string[], folder: string): number {
  const [first, second] = args.filter((arg) => !arg.startsWith('-'));
  const created = first === 'new' && second === 'change' ? prepareRepository(folder) : undefined;

  const program = programOf('@fission-ai/openspec', 'openspec', 'OpenSpec');
  const { error, status } = spawnSync(process.execPath, [program, ...args], {
    cwd: folder,
    env: {
      ...process.env,
      // The project did not choose to send statistics, but a developer can.
      OPENSPEC_TELEMETRY: process.env.OPENSPEC_TELEMETRY ?? '0',
      // Guild fixes the version, so a newer one is not an advice for the developer.
      OPENSPEC_NO_UPDATE_CHECK: '1',
    },
    stdio: 'inherit',
  });
  // A command without a change, such as `--help`, must not change where OpenSpec looks later.
  if (created && readdirSync(join(created, 'changes')).length === 0) rmSync(created, { recursive: true });
  if (error) throw error;
  // A signal has no code.
  return status ?? 1;
}

/**
 * OpenSpec uses the nearest specifications, and for a repository inside another one they can be those of the
 * outer one. An own folder makes it stay in the repository. Returns that folder when it creates it.
 */
function prepareRepository(folder: string): string | undefined {
  for (let at = resolve(folder); ; at = dirname(at)) {
    const own = ['changes', 'specs', 'config.yaml', 'config.yml'];
    if (own.some((name) => existsSync(join(at, 'openspec', name)))) return undefined;
    if (existsSync(join(at, '.git'))) {
      // A folder with other files is not one that Guild can remove.
      const isNew = !existsSync(join(at, 'openspec'));
      mkdirSync(join(at, 'openspec', 'changes'), { recursive: true });
      return isNew ? join(at, 'openspec') : undefined;
    }
    if (at === dirname(at)) return undefined;
  }
}
