import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Output } from '../cli.js';
import { programOf } from '../package.js';
import { editedFiles, prepareOpenBoard, syncOpenBoard, type OpenBoard, type Report } from './open-folder.js';
import { revisionOf } from './folder.js';
import { boardEnvironment } from './run.js';

export interface OpenOptions {
  web: boolean;
  output: Output;
  /** Program that shows the board, and its arguments. */
  command?: (web: boolean) => string[];
  /** Time between two looks at the folder, in milliseconds. */
  every?: number;
  /** Time between two questions to the remote when nothing changed here, in milliseconds. */
  fetchEvery?: number;
}

/** Opens the board of Backlog.md and keeps it current until it closes. Returns its exit code. */
export async function openBoard(
  folder: string,
  { web, output, command = backlogBoard, every = 2000, fetchEvery = 20_000 }: OpenOptions,
): Promise<number> {
  const board = prepareOpenBoard(folder);
  const say = (text: string): void => output.err(`guild: ${text}\n`);
  // A text in the middle of the terminal board would break it, so it waits for the end.
  const waiting: string[] = [];
  let problem: string | undefined;
  if (board.notice) say(board.notice);
  let last = 0;
  let seen = '';
  let known: string | undefined;

  const sync = (tell: (text: string) => void): Report => {
    // What is edited from here on makes the next look different.
    seen = signature(board);
    let report: Report;
    try {
      report = syncOpenBoard(board);
    } catch (error) {
      report = { shared: false, notices: [], problem: (error as Error).message };
    }
    last = Date.now();
    known = revisionOf(board.path, `refs/remotes/origin/${board.branch}`);
    report.notices.forEach(tell);
    // The files that came from the remote are not edits.
    if (report.shared && !report.problem && signature(board) !== seen) seen = '';
    return report;
  };

  problem = sync(say).problem;
  if (problem) say(`The board can be old. ${problem}`);

  const [program, ...args] = command(web);
  const child = spawn(program!, args, { cwd: board.path, stdio: 'inherit', env: boardEnvironment() });
  const closed = new Promise<number>((resolve, reject) => {
    child.on('error', reject);
    // A person who closes the web board with Ctrl+C has not found an error.
    child.on('exit', (code) => resolve(code ?? 0));
  });

  // The terminal sends them to both processes, and this one still has to share the last edit.
  const signals = ['SIGINT', 'SIGHUP', 'SIGTERM'] as const;
  const pass = (signal: NodeJS.Signals): void => {
    if (signal !== 'SIGINT') child.kill(signal);
  };
  for (const signal of signals) process.on(signal, pass);

  const timer = setInterval(() => {
    const quiet = Date.now() - last;
    // After a failure it does not insist at each look.
    const edited = !problem && signature(board) !== seen;
    const moved = !problem && revisionOf(board.path, `refs/remotes/origin/${board.branch}`) !== known;
    if (!edited && !moved && quiet < fetchEvery) return;
    const before = problem;
    problem = sync((text) => (web ? say(text) : void waiting.push(text))).problem;
    if (web && problem && problem !== before) say(problem);
  }, every);

  try {
    return await closed;
  } finally {
    clearInterval(timer);
    waiting.forEach(say);
    const report = sync(say);
    if (!report.shared) {
      say(`There are edits that are not shared. The next "guild board" shares them. They are in ${board.path}\n${report.problem}`);
    }
    for (const signal of signals) process.off(signal, pass);
  }
}

export function backlogBoard(web: boolean): string[] {
  // Who reaches the web board can read the files of the project, so the settings of the team do not say its address.
  const args = web ? ['browser', '--host', '127.0.0.1'] : ['board'];
  return [process.execPath, programOf('backlog.md', 'backlog', 'Backlog.md'), ...args];
}

/** Changes when a file of the board changes, without a question to Git. */
function signature(board: OpenBoard): string {
  const parts: string[] = [];
  const add = (file: string): void => {
    try {
      const stat = statSync(file);
      if (stat.isDirectory()) readdirSync(file).forEach((name) => add(join(file, name)));
      else parts.push(`${file} ${stat.mtimeMs} ${stat.size}`);
    } catch {
      // It was removed between both readings, and the next look sees it.
    }
  };
  editedFiles(board).forEach((name) => add(join(board.path, name)));
  return parts.sort().join('\n');
}
