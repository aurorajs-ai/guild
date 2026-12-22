import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { init } from './install/init.js';
import { terminal } from './install/terminal.js';
import { update } from './install/update.js';
import { packageVersion } from './package.js';

const USAGE = `Usage: guild <command> [options]

Commands:
  init       Install Guild in this project, or complete its installation
    --answers <file>  Read the answers from a file with the format of the profile
  update     Replace the files of Guild in every cloned repository

Options:
  --version  Print the Guild version
  --help     Print this help
`;

export interface Output {
  out(text: string): void;
  err(text: string): void;
}

type Command = (args: string[], output: Output) => void | Promise<void>;

const COMMANDS: Record<string, Command> = { init: runInit, update: runUpdate };

/** Runs the command and returns its exit code. */
export async function run(args: readonly string[], output: Output): Promise<number> {
  const [first, ...rest] = args;

  if (first === undefined || first === '--help') {
    output.out(USAGE);
    return 0;
  }
  if (first === '--version') {
    output.out(`${packageVersion()}\n`);
    return 0;
  }
  if (!Object.hasOwn(COMMANDS, first)) {
    output.err(`guild: unknown command "${first}"\n\n${USAGE}`);
    return 1;
  }

  try {
    await COMMANDS[first]?.(rest, output);
    return 0;
  } catch (error) {
    output.err(`guild: ${(error as Error).message}\n`);
    return 1;
  }
}

async function runInit(args: string[], { out }: Output): Promise<void> {
  const { values } = parseArgs({ args, options: { answers: { type: 'string' } } });
  const answers =
    values.answers === undefined ? undefined : readFileSync(resolve(values.answers), 'utf8');
  const interactive = process.stdin.isTTY && process.stdout.isTTY;

  const { installed, notCloned, missing } = await init(process.cwd(), {
    ...(answers !== undefined && { answers }),
    ...(interactive && { prompter: terminal }),
  });

  out(`Guild ${packageVersion()} is installed in: ${installed.join(', ')}\n`);
  for (const id of notCloned) {
    out(`${id} is not cloned. Clone it at its path and run "guild init" again.\n`);
  }
  if (missing.length > 0) {
    out(`\nMissing data:\n`);
    for (const { key, owner } of missing) out(`  ${key}${owner ? ` (@${owner})` : ''}\n`);
  }
  out('\nNext step: install the packages, open Claude Code and run /guild-setup\n');
}

function runUpdate(args: string[], { out }: Output): void {
  parseArgs({ args, options: {} });
  const { installed, notCloned } = update(process.cwd());
  out(`Guild ${packageVersion()} is updated in: ${installed.join(', ')}\n`);
  for (const id of notCloned) out(`${id} is not cloned, so it was not updated.\n`);
}
