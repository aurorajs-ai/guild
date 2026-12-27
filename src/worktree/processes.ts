import { spawnSync, type ChildProcess } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

/**
 * Stops a process that has its own group and everything that it started, which would keep the ports. It waits some
 * milliseconds until they end by themselves, and then it ends them.
 */
export async function stopTree({ pid, exitCode }: ChildProcess, grace: number): Promise<void> {
  if (pid === undefined) return;
  if (process.platform === 'win32') {
    // Windows can give the number of a process that ended to another one.
    if (exitCode !== null) return;
    // There is no request to end that every program receives, and without its parent Windows does not find a process.
    spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }
  if (!signal(pid, 'SIGTERM')) return;
  for (const limit = Date.now() + grace; Date.now() < limit; await wait(50)) if (!signal(pid, 0)) return;
  signal(pid, 'SIGKILL');
  for (const limit = Date.now() + 5_000; Date.now() < limit && signal(pid, 0); ) await wait(20);
}

/** Returns whether the group still has a process. */
function signal(group: number, name: NodeJS.Signals | 0): boolean {
  try {
    return process.kill(-group, name);
  } catch {
    return false;
  }
}
