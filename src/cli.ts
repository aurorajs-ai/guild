import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { check } from './check/check.js';
import { setDeveloper } from './check/identity.js';
import { reportText, sessionStartMessage } from './check/report.js';
import { init } from './install/init.js';
import { terminal } from './install/terminal.js';
import { update } from './install/update.js';
import { packageVersion } from './package.js';

const USAGE = `Usage: guild <command> [options]

Commands:
  init       Install Guild in this project, or complete its installation
    --answers <file>  Read the answers from a file with the format of the profile
  update     Replace the files of Guild in every cloned repository
  check      Say whether each repository is ready, and what is missing
    --repo <id>       Check only one repository
    --json            Print the result as JSON
  identity <id>  Record which person of the team works in these clones

Options:
  --version  Print the Guild version
  --help     Print this help
`;

export interface Output {
  out(text: string): void;
  err(text: string): void;
}

/** A command returns its exit code, or nothing when it is zero. */
type Command = (args: string[], output: Output) => void | Promise<void | number>;

const COMMANDS: Record<string, Command> = {
  init: runInit,
  update: runUpdate,
  check: runCheck,
  identity: runIdentity,
  // Used by `.guild/bootstrap.mjs`, so the help does not name it.
  'session-start': runSessionStart,
};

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
    return (await COMMANDS[first]?.(rest, output)) ?? 0;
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

async function runCheck(args: string[], { out }: Output): Promise<number> {
  const { values } = parseArgs({
    args,
    options: { repo: { type: 'string' }, json: { type: 'boolean' } },
  });
  const readiness = await check(process.cwd(), values.repo);
  out(values.json ? `${JSON.stringify(readiness, null, 2)}\n` : reportText(readiness));
  return readiness.ready ? 0 : 1;
}

function runIdentity(args: string[], { out }: Output): void {
  const { positionals } = parseArgs({ args, options: {}, allowPositionals: true });
  const [id] = positionals;
  if (id === undefined || positionals.length > 1) throw new Error('Usage: guild identity <id>');
  setDeveloper(process.cwd(), id);
  out(`@${id} works in the clones of this project.\n`);
}

async function runSessionStart(args: string[], { out }: Output): Promise<void> {
  parseArgs({ args, options: {} });
  const message = sessionStartMessage(await check(process.cwd()));
  if (message) out(`${message}\n`);
}
