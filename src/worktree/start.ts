import { spawn } from 'node:child_process';
import type { Output } from '../cli.js';
import { repositoryOf } from '../profile/find.js';
import { PLACE, type Port } from '../profile/parse.js';
import { environment } from '../setup/run-command.js';
import { valuesOf } from './add.js';
import { listOf, numberOf, portsOf } from './ports.js';

/** Starts the application with the ports of the checkout, in the terminal of the person. Returns its exit code. */
export function startApplication(folder: string, { out }: Output): Promise<number> {
  const { current } = repositoryOf(folder);
  const { commands, ports: usual = [] } = valuesOf(folder);
  const command = commands?.start;
  if (!command) throw new Error('Nobody has said how the application starts. /guild-setup asks for it');
  if (!('run' in command)) {
    out(`This repository has no application to start: ${command.notApplicable}\n`);
    return Promise.resolve(0);
  }

  const number = numberOf(current, usual ?? []);
  const ports = portsOf(number, usual ?? []);
  if (ports.length > 0) out(`Starting with ${listOf(ports)}\n`);
  return new Promise((resolve, reject) => {
    const child = spawn(withPorts(command.run, ports), {
      cwd: current,
      env: { ...environment(), ...variablesOf(ports, number) },
      shell: true,
      stdio: 'inherit',
    });
    // The terminal sends it to both processes, and Guild waits until the application ends.
    const ignore = (): void => {};
    const forward = (name: NodeJS.Signals): void => void child.kill(name);
    process.on('SIGINT', ignore).on('SIGTERM', forward).on('SIGHUP', forward);
    const forget = (): void => {
      process.off('SIGINT', ignore).off('SIGTERM', forward).off('SIGHUP', forward);
    };
    child.on('error', (error) => {
      forget();
      reject(error);
    });
    child.on('close', (code) => {
      forget();
      resolve(code ?? 1);
    });
  });
}

/** Writes the ports in the places where the command names them. The profile has no other name there. */
export function withPorts(command: string, ports: readonly Port[]): string {
  return command.replace(PLACE, (place, name) => `${ports.find((port) => port.name === name)?.port ?? place}`);
}

/** The number lets the project separate what the ports do not, such as the cookies or the database. */
export function variablesOf(ports: readonly Port[], number: number): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(ports.map(({ name, port }) => [name, String(port)])),
    GUILD_WORKTREE: String(number),
  };
}
