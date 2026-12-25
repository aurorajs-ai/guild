import { execFileSync } from 'node:child_process';

/** Runs `gh` in a folder and returns its output. */
export type GitHub = (args: readonly string[], folder: string) => string;

export function runGitHub(args: readonly string[], folder: string): string {
  try {
    return runProgram('gh', args, folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('gh is not installed', { cause: error });
    }
    throw new Error(`GitHub could not be read: ${reason(error)}`, { cause: error });
  }
}

export function runProgram(program: string, args: readonly string[], folder: string): string {
  return execFileSync(program, args, {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** What a program wrote about its failure says more than the message of Node. */
export function reason(error: unknown): string {
  const { stderr, message } = error as Error & { stderr?: string };
  return stderr?.trim() || message;
}
