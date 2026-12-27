import { spawn, type ChildProcess } from 'node:child_process';
import { delimiter } from 'node:path';
import type { Readable } from 'node:stream';

export interface RunOptions {
  /** Variables that the command also receives. */
  variables?: NodeJS.ProcessEnv;
  /** Receives the process, which then has its own group, so that `stopTree` can end everything that it started. */
  onStart?: (child: ChildProcess) => void;
}

/**
 * Runs a command of the profile in the shell of the system, because the project wrote it for that shell,
 * and shows its output while it runs.
 */
export function runCommand(
  command: string,
  folder: string,
  { out, err }: { out(text: string): void; err(text: string): void },
  { variables, onStart }: RunOptions = {},
): Promise<{ started: boolean; exitCode: number }> {
  return new Promise((resolve, reject) => {
    // Without input, a command that asks something ends instead of waiting forever.
    const child = spawn(command, {
      cwd: folder,
      env: { ...environment(), ...variables },
      shell: true,
      // Windows would open a window, and there `taskkill` finds the processes without a group.
      detached: onStart !== undefined && process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    onStart?.(child);
    let errors = '';
    const show = (stream: Readable, write: (text: string) => void): void => {
      stream.setEncoding('utf8').on('data', write);
    };
    show(child.stdout, out);
    show(child.stderr, (text) => {
      errors = (errors + text).slice(-10_000);
      err(text);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      // A signal has no code, and only a command that started can receive one.
      const exitCode = code ?? 1;
      const started =
        process.platform === 'win32'
          ? startedOnWindows(command, exitCode, errors)
          : exitCode !== 127 && exitCode !== 126;
      resolve({ started, exitCode });
    });
  });
}

/**
 * The environment without what `npx` adds for Guild. Its programs and options belong to the repository where
 * Guild runs, and the command must also work without them.
 */
export function environment(): NodeJS.ProcessEnv {
  const added = /[\\/](node_modules[\\/]\.bin|node-gyp-bin)[\\/]?$/;
  const env = { ...process.env };
  for (const [name, value = ''] of Object.entries(env)) {
    // Windows accepts any case in the names.
    if (name.toUpperCase() === 'PATH') {
      env[name] = value.split(delimiter).filter((folder) => !added.test(folder)).join(delimiter);
    } else if (/^npm_config_(yes|local_prefix)$/i.test(name)) {
      delete env[name];
    }
  }
  return env;
}

/**
 * For an unknown command, `cmd.exe` ends with 9009 or 1. With 1 only its message tells the difference. The
 * message is translated, but in every language it starts with the name of the command in quotes.
 */
function startedOnWindows(command: string, exitCode: number, errors: string): boolean {
  if (exitCode === 9009) return false;
  if (exitCode !== 1) return true;
  return !errors.split(/\r?\n/).some((line) => {
    const name = /^(['"])(.+?)\1 /.exec(line)?.[2];
    return name !== undefined && command.includes(name);
  });
}
