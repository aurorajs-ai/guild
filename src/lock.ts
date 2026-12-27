import { linkSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const LOCK_WAIT = 60_000;

export interface Lock {
  /** File that a process has while it works. */
  lock: string;
  /** What the other process does, for the message. */
  use?: string;
  /** Moment when it stops waiting, in milliseconds. */
  deadline?: number;
}

/** Runs an action while no other process of this machine has the lock. */
export function withLock<T>({ lock, use = 'using the board', deadline }: Lock, action: () => T): T {
  const limit = deadline ?? Date.now() + LOCK_WAIT;
  while (!take(lock)) {
    if (Date.now() > limit) {
      // After a short wait, the other session is probably alive.
      const advice = deadline === undefined ? `. If there is none, delete ${lock}` : ' at this moment';
      throw new Error(`Another session is ${use}${advice}`);
    }
    pause(100);
  }
  try {
    return action();
  } finally {
    if (ownerOf(lock) === process.pid) rmSync(lock, { force: true });
  }
}

/** Stops the process some milliseconds. The commands of Guild do one thing at a time, so it has nothing else to do. */
export function pause(time: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, time);
}

function take(lock: string): boolean {
  const own = `${lock}.${process.pid}`;
  try {
    // The lock appears with its number already written, so nobody finds it empty.
    writeFileSync(own, String(process.pid));
    linkSync(own, lock);
    return true;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    // Windows reports a file that another process is deleting as one without permission.
    if (code !== 'EEXIST' && code !== 'EPERM') throw error;
  } finally {
    rmSync(own, { force: true });
  }
  const owner = ownerOf(lock);
  if (owner !== undefined && !isAlive(owner)) removeStale(lock, own);
  return false;
}

/** Two processes can find the same lock of a dead one, and only one of them can move it. */
function removeStale(lock: string, own: string): void {
  try {
    renameSync(lock, own);
  } catch {
    return;
  }
  const owner = ownerOf(own);
  try {
    // Another process took it between the reading and the move, so it goes back.
    if (owner !== undefined && isAlive(owner)) linkSync(own, lock);
  } finally {
    rmSync(own, { force: true });
  }
}

function ownerOf(lock: string): number | undefined {
  try {
    return Number(readFileSync(lock, 'utf8'));
  } catch {
    return undefined;
  }
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
