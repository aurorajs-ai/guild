import { type ChildProcess } from 'node:child_process';
import { rmSync } from 'node:fs';
import { connect } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { git } from '../board/folder.js';
import type { Output } from '../cli.js';
import { isAlive } from '../lock.js';
import { repositoryOf } from '../profile/find.js';
import type { Command, Port } from '../profile/parse.js';
import { runCommand } from '../setup/run-command.js';
import { createPlace, folderFor, valuesOf } from './add.js';
import { worktreesOf } from './list.js';
import { listOf } from './ports.js';
import { stopTree } from './processes.js';
import { variablesOf, withPorts } from './start.js';

const PREFIX = 'guild-try-';

export interface TryOptions {
  /** Time to wait for the ports, in milliseconds. */
  limit?: number;
  /** Time that the application has to end by itself. */
  grace?: number;
}

/**
 * Proves what the profile says of the worktrees in a temporary one: the preparation, the tests and the start. It says
 * the result of each step and leaves nothing behind. Returns the exit code.
 */
export async function tryWorktree(
  folder: string,
  output: Output,
  { limit = 180_000, grace = 10_000 }: TryOptions = {},
): Promise<number> {
  const { main } = repositoryOf(folder);
  const values = valuesOf(folder);
  removeOld(main);

  const branch = `${PREFIX}${process.pid}`;
  const stopped = new AbortController();
  let running: ChildProcess | undefined;
  const interrupt = (): void => {
    if (stopped.signal.aborted) return;
    stopped.abort();
    output.err('guild: interrupted. Removing the trial\n');
    if (running) void stopTree(running, grace);
  };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
  for (const name of signals) process.on(name, interrupt);

  /** Runs a command until it ends and says the result. */
  const step = async (name: string, command: Command | null | undefined, path: string): Promise<boolean> => {
    if (stopped.signal.aborted) return false;
    if (!command || !('run' in command)) {
      output.out(`skip  ${name}: ${command ? command.notApplicable : 'nobody has said the command'}\n`);
      return true;
    }
    const began = Date.now();
    let text = '';
    const keep = (part: string): void => void (text += part);
    const { exitCode } = await runCommand(command.run, path, { out: keep, err: keep }, {
      onStart: (child) => (running = child),
    });
    running = undefined;
    if (stopped.signal.aborted) return false;
    if (exitCode === 0) output.out(`ok    ${name} (${seconds(began)} s)\n`);
    else output.err(`${text}\nfail  ${name}: it ended with exit code ${exitCode}\n`);
    return exitCode === 0;
  };

  /** Starts the application, waits for its ports and stops it. */
  const start = async (command: Command | null | undefined, path: string, number: number, ports: Port[]) => {
    if (stopped.signal.aborted || !command || !('run' in command)) return step('start', command, path);
    const used = await answering(ports);
    if (used.length > 0) {
      output.err(`fail  start: another program uses ${listOf(used)}\n`);
      return false;
    }
    const began = Date.now();
    let text = '';
    const keep = (part: string): void => void (text += part);
    let ended: number | undefined;
    const end = runCommand(withPorts(command.run, ports), path, { out: keep, err: keep }, {
      variables: variablesOf(ports, number),
      onStart: (child) => (running = child),
    }).then(({ exitCode }) => (ended = exitCode));

    // Without ports, an application that works is one that does not end.
    const until = began + (ports.length > 0 ? limit : Math.min(limit, 5_000));
    let silent = ports;
    while (ended === undefined && !stopped.signal.aborted && Date.now() < until) {
      const answers = await answering(silent);
      silent = silent.filter((port) => !answers.includes(port));
      if (ports.length > 0 && silent.length === 0) break;
      await wait(100);
    }
    const early = ended;
    if (running) await stopTree(running, grace);
    await end;
    running = undefined;
    if (stopped.signal.aborted) return false;

    const left = await answering(ports);
    const problem =
      early !== undefined
        ? `it ended with exit code ${early}`
        : silent.length > 0
          ? `${listOf(silent)} did not answer in ${Math.round(limit / 1000)} s`
          : left.length > 0
            ? `${listOf(left)} still answers after the end of the application. Stop that program`
            : undefined;
    if (problem === undefined) {
      output.out(`ok    start (${seconds(began)} s)${ports.length > 0 ? `: ${listOf(ports)}` : ''}\n`);
    } else output.err(`${text}\nfail  start: ${problem}\n`);
    return problem === undefined;
  };

  let passed = false;
  try {
    const { path, number, ports } = createPlace(folder, branch, values, output);
    if (await step('preparation', values.worktree?.prepare, path)) {
      const tested = await step('tests', values.commands?.test, path);
      passed = (await start(values.commands?.start, path, number, ports)) && tested;
    }
  } finally {
    try {
      removeTrial(main, branch);
    } finally {
      for (const name of signals) process.off(name, interrupt);
    }
  }
  if (stopped.signal.aborted) return 130;
  return passed ? 0 : 1;
}

/** Removes the trials of processes that were killed, which could not do it. */
function removeOld(main: string): void {
  const names = git(main, 'for-each-ref', '--format=%(refname:lstrip=2)', `refs/heads/${PREFIX}*`).split(/\r?\n/);
  for (const name of names) {
    const pid = new RegExp(`^${PREFIX}(\\d+)$`).exec(name)?.[1];
    if (pid !== undefined && !isAlive(Number(pid))) removeTrial(main, name);
  }
}

function removeTrial(main: string, branch: string): void {
  const path = folderFor(main, branch);
  // Windows can keep the files of a process for a moment after its end, and Git would not try again.
  rmSync(path, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  if (worktreesOf(main).some((worktree) => worktree.branch === branch)) {
    git(main, 'worktree', 'remove', '--force', path);
  }
  if (git(main, 'for-each-ref', `refs/heads/${branch}`) !== '') git(main, 'branch', '--quiet', '-D', branch);
}

/** The ports where a program accepts a connection, in any address of this machine. */
async function answering(ports: readonly Port[]): Promise<Port[]> {
  const answers = await Promise.all(
    ports.map(
      ({ port }) =>
        new Promise<boolean>((resolve) => {
          const socket = connect({ port, host: 'localhost', timeout: 1_000 });
          const end = (answer: boolean) => (): void => {
            socket.destroy();
            resolve(answer);
          };
          socket.on('connect', end(true)).on('error', end(false)).on('timeout', end(false));
        }),
    ),
  );
  return ports.filter((_, index) => answers[index]);
}

const seconds = (since: number): number => Math.round((Date.now() - since) / 1000);
