import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openBoard } from './board/open.js';
import { runOnBoard, withInput } from './board/run.js';
import { boardForSession, startTask, syncTasks } from './board/state.js';
import { check } from './check/check.js';
import { developerOf, setDeveloper, type Developer } from './check/identity.js';
import { reportText, sessionStartMessage } from './check/report.js';
import { runGitHub } from './github.js';
import { init } from './install/init.js';
import { readText } from './install/read-text.js';
import { terminal } from './install/terminal.js';
import { update } from './install/update.js';
import { runOpenSpec } from './openspec.js';
import { packageVersion } from './package.js';
import { findProject } from './profile/find.js';
import { parseProfile } from './profile/parse.js';
import { prune } from './prune.js';
import { sessionContext } from './session-context.js';
import { answer, next, postpone, skip, verify } from './setup/interview.js';
import { addWorktree } from './worktree/add.js';
import { startApplication } from './worktree/start.js';
import { tryWorktree } from './worktree/try.js';

const USAGE = `Usage: guild <command> [options]

Commands:
  init       Install Guild in this project, or complete its installation
    --answers <file>  Read the answers from a file with the format of the profile
  update     Replace the files of Guild in every cloned repository
  check      Say whether each repository is ready, and what is missing
    --repo <id>       Check only one repository
    --json            Print the result as JSON
  identity <id>  Record which person of the team works in these clones
  profile    Complete the profile. /guild-setup uses these commands
    next [--repo <id>]            Print the next missing value as JSON
    set <key> <answer>...         Record an answer; --none records an empty list
    pending <key> <person>        Record who must answer
    skip <key> <reason>           Record that a repository has no such command
    verify <key> [<command>]      Run a command in its repository and record it if it starts
  openspec <arguments>  Run the OpenSpec version that Guild fixes
  board      Open the board of tasks, which is in the main branch; --web, in the browser. Each change is shared
    run <arguments>           Run Backlog.md
    start <task> [--take]     Put a task in progress for you; --take, also if it is of another person
    sync                      Bring the changes and end the tasks whose pull request was merged
  worktree add <branch>  Create the worktree of a branch, or prepare the one that it has, and print its folder
    try                    Prove the preparation, the tests and the start in a temporary worktree
  start      Start the application with the ports of this checkout
  prune      List the branches and worktrees of this repository whose pull request was merged
    --yes             Remove them, with their remote branches, and update the main branch

Options:
  --version  Print the Guild version
  --help     Print this help
`;

export interface Output {
  out(text: string): void;
  err(text: string): void;
}

/** A command returns its exit code, or nothing when it is zero. */
type Command = (args: string[], output: Output) => void | number | Promise<void | number>;

const COMMANDS: Record<string, Command> = {
  init: runInit,
  update: runUpdate,
  check: runCheck,
  identity: runIdentity,
  profile: runProfile,
  openspec: (args) => runOpenSpec(args, process.cwd()),
  board: runBoard,
  worktree: runWorktree,
  start: runStart,
  prune: runPrune,
  // Used by `.guild/bootstrap.mjs`, so the help does not name it.
  'session-start': runSessionStart,
};

/**
 * Git gives these variables to a hook or an alias, and Backlog.md accepts its own. With them, a command would act
 * on another place than the folder that Guild says.
 */
const PLACES = [
  ...['GIT_DIR', 'GIT_WORK_TREE', 'GIT_IMPLICIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_PREFIX'],
  ...['GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE'],
  ...['BACKLOG_CWD', 'BACKLOG_FORCE_PROJECT_ROOT'],
];

/** Runs the command and returns its exit code. */
export async function run(args: readonly string[], output: Output): Promise<number> {
  const [first, ...rest] = args;
  for (const name of PLACES) delete process.env[name];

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
    values.answers === undefined ? undefined : readText(resolve(values.answers));
  const interactive = process.stdin.isTTY && process.stdout.isTTY;

  const { installed, notCloned, missing, board } = await init(process.cwd(), {
    ...(answers !== undefined && { answers }),
    ...(interactive && { prompter: terminal }),
  });

  out(`Guild ${packageVersion()} is installed in: ${installed.join(', ')}\n`);
  for (const id of notCloned) {
    out(`${id} is not cloned. Clone it at its path and run "guild init" again.\n`);
  }
  if (board) {
    out(
      '\nThe board is created. The team needs to push to the main branch without a pull request. GitHub Actions does ' +
        'not run for a change of the tasks, but another service that reacts to a push must ignore "[skip ci]".\n',
    );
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
  const readiness = await check(process.cwd(), values.repo, (gh, folder) => runGitHub(gh, folder, 10_000));
  out(values.json ? `${JSON.stringify(readiness, null, 2)}\n` : reportText(readiness));
  return readiness.ready ? 0 : 1;
}

function runIdentity(args: string[], { out }: Output): void {
  const { positionals } = parseArgs({ args, options: {}, allowPositionals: true });
  const [id] = positionals;
  if (id === undefined || positionals.length > 1) throw new Error('Usage: guild identity <id>');
  const { skipped } = setDeveloper(process.cwd(), id);
  out(`@${id} works in the clones of this project.\n`);
  for (const clone of skipped) {
    out(`${clone} has no Guild files, so the identity was not recorded there. Run "guild init" first.\n`);
  }
}

const PROFILE_USAGE: Record<string, string> = {
  next: '[--repo <id>]',
  set: '<key> <answer>...',
  pending: '<key> <person>',
  skip: '<key> <reason>',
  verify: '<key> [<command>]',
};

async function runProfile([action = '', ...args]: string[], output: Output): Promise<void> {
  const usage = (name: string): Error =>
    new Error(`Usage: guild profile ${name} ${PROFILE_USAGE[name]}`);
  const folder = process.cwd();

  if (action === 'next') {
    const { values } = parseArgs({ args, options: { repo: { type: 'string' } } });
    output.out(`${JSON.stringify(next(folder, values.repo), null, 2)}\n`);
    return;
  }
  if (!Object.hasOwn(PROFILE_USAGE, action)) {
    throw new Error(Object.keys(PROFILE_USAGE).map((name) => usage(name).message).join('\n'));
  }

  const { values, positionals } = parseArgs({
    args,
    options: action === 'set' ? { none: { type: 'boolean' } } : {},
    allowPositionals: true,
  });
  const [key, second, ...rest] = positionals;
  if (key === undefined) throw usage(action);

  if (action === 'set') {
    answer(folder, key, positionals.slice(1), values.none === true);
  } else if (action === 'verify') {
    if (rest.length > 0) throw usage(action);
    const exitCode = await verify(folder, key, second, output);
    output.out(`The command started and ended with exit code ${exitCode}.\n`);
  } else {
    if (second === undefined || rest.length > 0) throw usage(action);
    if (action === 'pending') postpone(folder, key, second);
    else skip(folder, key, second);
  }
  output.out(`${key} is recorded.\n`);
}

function runBoard([action, ...args]: string[], output: Output): number | void | Promise<number> {
  const folder = process.cwd();
  if (action === 'run') {
    return withInput(args, process.stdin).then((complete) => runOnBoard(complete, folder, { output }));
  }
  if (action === 'start') {
    const { values, positionals } = parseArgs({
      args,
      options: { take: { type: 'boolean' } },
      allowPositionals: true,
    });
    const [name] = positionals;
    if (name === undefined || positionals.length > 1) throw new Error('Usage: guild board start <task> [--take]');
    const developer = developerIn(folder);
    return startTask(name, folder, { developer, take: values.take === true, output });
  }
  if (action === 'sync') {
    parseArgs({ args, options: {} });
    return syncTasks(folder, { output });
  }
  if (action === undefined || action === '--web') {
    parseArgs({ args, options: {} });
    return openBoard(folder, { web: action === '--web', output });
  }
  throw new Error('Usage: guild board [--web] | run <arguments of Backlog.md> | start <task> [--take] | sync');
}

function developerIn(folder: string): Developer {
  const { team } = parseProfile(readFileSync(findProject(folder).profile, 'utf8'));
  return developerOf(folder, (team ?? []).map(({ id }) => id));
}

function runWorktree([action, ...args]: string[], output: Output): Promise<number> {
  const { positionals } = parseArgs({ args, options: {}, allowPositionals: true });
  const [branch] = positionals;
  if (action === 'try' && positionals.length === 0) return tryWorktree(process.cwd(), output);
  if (action !== 'add' || branch === undefined || positionals.length > 1) {
    throw new Error('Usage: guild worktree add <branch> | try');
  }
  return addWorktree(process.cwd(), branch, output);
}

function runStart(args: string[], output: Output): Promise<number> {
  parseArgs({ args, options: {} });
  return startApplication(process.cwd(), output);
}

function runPrune(args: string[], output: Output): number {
  const { values } = parseArgs({ args, options: { yes: { type: 'boolean' } } });
  return prune(process.cwd(), { yes: values.yes === true, output });
}

async function runSessionStart(args: string[], { out }: Output): Promise<void> {
  parseArgs({ args, options: {} });
  const readiness = await check(process.cwd());
  const message = sessionStartMessage(readiness);
  const board = boardForSession(process.cwd(), { developer: readiness.developer });
  const context = sessionContext(process.cwd(), readiness.developer, { message, board });
  out(`${JSON.stringify({ message, context })}\n`);
}
