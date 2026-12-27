import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import type { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import type { Output } from '../cli.js';
import { withLock } from '../lock.js';
import { followRemote } from '../main-checkout.js';
import { programOf } from '../package.js';
import { repositoryOf } from '../profile/find.js';
import {
  boardFiles,
  boardFolder,
  fetch,
  finish,
  git,
  runGit,
  refresh,
  type BoardFolder,
} from './folder.js';
import { refusePrograms } from './programs.js';
import { CONFIG } from './settings.js';

export interface Result {
  code: number;
  out: string;
  err: string;
}

/** Runs Backlog.md in a folder. */
type Program = (args: readonly string[], folder: string) => Result;

export interface RunOptions {
  output: Output;
  program?: Program;
}

const ATTEMPTS = 3;

/** They stay open, or they set up the project, so they are not one change that can be shared. */
const NOT_A_CHANGE = ['board', 'browser', 'init', 'mcp'];

/**
 * Runs a command of Backlog.md on the last version of the main branch and shares its result. If it cannot be
 * shared, the folder stays as the remote is. Returns the exit code of the command.
 */
export function runOnBoard(
  args: readonly string[],
  folder: string,
  { output, program = backlog }: RunOptions,
): number {
  const [name = ''] = args;
  // An option before the name could hide one of them.
  if (name === '' || name.startsWith('-') || NOT_A_CHANGE.includes(name)) {
    throw new Error(`"guild board run" does not run "${name}". Use it to read and change tasks`);
  }
  if (args.includes('--watch')) {
    throw new Error('"guild board run" does not run a command with --watch, because it does not end');
  }
  const code = changeBoard(folder, (place) => program(args, place), { output });
  // Backlog.md recommends another way there, and npx cuts that text on Windows.
  if (args.includes('--help') || args.includes('-h')) output.out(INPUT_HELP);
  return code;
}

const INPUT_HELP = `
With Guild, give a text of several lines through the input, with - in its place:
  npx --no guild board run task edit T-1 --plan - <<'EOF'
  First line
  Second line
  EOF
`;

/** Puts the text of the input in the place of "-". On Windows, npx cuts a command at its first line break. */
export async function withInput(args: readonly string[], input: Readable): Promise<readonly string[]> {
  const isInput = (arg: string): boolean => /^(--[a-z-]+=)?-$/.test(arg);
  const places = args.filter(isInput).length;
  if (places === 0) return args;
  if (places > 1) {
    throw new Error('The input is only one text, so only one option can have "-". Give the others in another command');
  }
  const bytes = await buffer(input);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n').trimEnd();
  } catch {
    throw new Error('The text of the input is not in UTF-8');
  }
  if (text.trim() === '') throw new Error('An option has "-", which takes its text from the input, and the input is empty');
  return args.map((arg) => (isInput(arg) ? arg.slice(0, -1) + text : arg));
}

export interface ChangeOptions {
  output: Output;
  /** The action reads the tasks each time, so it can run again although another person changed the same one. */
  rereads?: boolean;
  /** Moment when it stops waiting for the remote and for another session, in milliseconds. */
  deadline?: number;
  /** Receives why the main checkout is not current, or nothing when it is. */
  onMain?: (problem: string | undefined) => void;
}

/** Runs an action on the last version of the board and shares what it changed. Returns its exit code. */
export function changeBoard(
  folder: string,
  action: (place: string) => Result,
  { output, rereads = false, deadline, onMain }: ChangeOptions,
): number {
  const board: BoardFolder = { ...boardFolder(folder), ...(deadline !== undefined && { deadline }) };
  const { main } = repositoryOf(folder);
  const follow = (commit: string): void => {
    const problem = followRemote(main, board.branch, commit);
    onMain?.(problem);
  };
  return withLock(board, () => {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const base = refresh(board, output.err);
      let result: Result;
      let shared: boolean;
      try {
        if (boardFiles(board.path).length === 0) {
          throw new Error('The main branch has no board. Run "guild init" and merge its files');
        }
        refusePrograms(board.path, base);
        follow(base);
        result = action(board.path);
        shared = result.code !== 0 || share(board, base, rereads);
      } catch (error) {
        try {
          finish(board);
        } catch {
          // The first error says more, and the next command creates the folder again.
        }
        throw error;
      }
      try {
        finish(board);
      } catch (error) {
        // The change is already shared, and the next command creates the folder again.
        output.err(`guild: ${board.path} could not be cleaned: ${(error as Error).message}\n`);
      }
      if (!shared) continue;
      const now = git(main, 'rev-parse', `refs/remotes/origin/${board.branch}`).trim();
      if (now !== base) follow(now);
      output.out(result.out);
      output.err(result.err);
      return result.code;
    }
    throw new Error('Other people are changing the board at this moment, so nothing was changed. Try again');
  });
}

/** Commits and pushes the change of a command. Returns false when it must run again on a newer version. */
function share({ path, branch, deadline }: BoardFolder, base: string, rereads: boolean): boolean {
  // Backlog.md can make its own commits, and one change is one commit.
  git(path, 'reset', '--quiet', '--soft', base);
  git(path, 'add', '--all', '--', ...boardFiles(path));
  const changes = git(path, 'diff', '--cached', '--name-status', '--no-renames', '-z', base);
  if (changes === '') return true;
  // A program that signs can ask the person, and this also runs when a session starts.
  git(path, 'commit', '--quiet', '--allow-empty', '--no-gpg-sign', '-m', messageOf(changes));

  const commit = git(path, 'rev-parse', 'HEAD').trim();
  let reason: Error;
  try {
    runGit(path, ['push', '--quiet', '--no-follow-tags', 'origin', `HEAD:refs/heads/${branch}`], deadline);
    return true;
  } catch (error) {
    reason = error as Error;
  }

  let remote: string;
  try {
    remote = fetch(path, branch, deadline);
  } catch (error) {
    throw new Error(
      'The connection ended, so it is not known whether the change was shared. Look at the board before you ' +
        `repeat the command. ${(error as Error).message}`,
      { cause: error },
    );
  }
  // The connection can end after the remote accepted the push.
  if (git(path, 'merge-base', commit, remote).trim() === commit) return true;
  if (remote === base) {
    throw new Error(
      `The change was not shared, so it was not made. The team needs to push to ${branch} without a pull ` +
        `request. The remote said:\n${reason.message}`,
    );
  }
  if (rereads) return false;
  // A command that runs again could replace what another person has just written. Backlog.md writes its data
  // version in the settings by itself, and that is not the text of anybody.
  const theirs = git(path, 'diff', '--name-only', '--no-renames', '-z', base, remote).split('\0');
  const both = entriesOf(changes)
    .filter(({ status, file }) => status !== 'A' && file !== CONFIG && theirs.includes(file))
    .map(({ file }) => titleOf(file));
  if (both.length > 0) {
    throw new Error(`${both.join(', ')} changed in the meantime, so nothing was changed. Read it again`);
  }
  return false;
}

const VERBS: Record<string, string> = { A: 'add', M: 'change', D: 'remove' };

export function messageOf(changes: string): string {
  const [first, ...others] = entriesOf(changes);
  const more = others.length > 0 ? ` and ${others.length} more` : '';
  // GitHub does not start the checks of the code for a change of the tasks.
  return `chore(board): ${VERBS[first?.status ?? ''] ?? 'change'} ${titleOf(first?.file ?? '')}${more} [skip ci]`;
}

/** Reads pairs of status and file. */
function entriesOf(changes: string): { status: string; file: string }[] {
  const parts = changes.split('\0');
  const entries = [];
  for (let at = 0; at + 1 < parts.length; at += 2) entries.push({ status: parts[at]!, file: parts[at + 1]! });
  return entries;
}

function titleOf(file: string): string {
  return basename(file, '.md');
}

/** Runs the version of Backlog.md that Guild fixes. */
export function backlog(args: readonly string[], folder: string): Result {
  const { error, status, stdout, stderr } = spawnSync(
    process.execPath,
    [programOf('backlog.md', 'backlog', 'Backlog.md'), ...args],
    { cwd: folder, encoding: 'utf8', env: boardEnvironment(), input: '', maxBuffer: 64 * 1024 * 1024 },
  );
  if (error) throw error;
  // A signal has no code.
  return { code: status ?? 1, out: stdout, err: stderr };
}

/**
 * Environment of Backlog.md. Its commits have no hooks and no signature, and the editor is the one of the person:
 * without a variable, Backlog.md would run the one that the settings of the team say.
 */
export function boardEnvironment(): NodeJS.ProcessEnv {
  const { EDITOR, VISUAL, GIT_CONFIG_COUNT } = process.env;
  // After those that the environment already has.
  const count = Number(GIT_CONFIG_COUNT ?? 0);
  return {
    ...process.env,
    EDITOR: EDITOR || VISUAL || (process.platform === 'win32' ? 'notepad' : 'vi'),
    GIT_CONFIG_COUNT: String(count + 2),
    [`GIT_CONFIG_KEY_${count}`]: 'core.hooksPath',
    [`GIT_CONFIG_VALUE_${count}`]: '.git/no-hooks',
    [`GIT_CONFIG_KEY_${count + 1}`]: 'commit.gpgsign',
    [`GIT_CONFIG_VALUE_${count + 1}`]: 'false',
  };
}
