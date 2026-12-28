import { existsSync, readFileSync } from 'node:fs';
import type { Developer } from '../check/identity.js';
import type { Output } from '../cli.js';
import { runGitHub, type GitHub } from '../github.js';
import { findProject, repositoryOf } from '../profile/find.js';
import { parseProfile } from '../profile/parse.js';
import { boardFolder, timeLeft } from './folder.js';
import { backlog, changeBoard, type ChangeOptions, type Result } from './run.js';
import { settingsHere, settingsInMain } from './settings.js';
import { branchOf, findTask, isStatus, tasksFolder, tasksIn, type Task } from './tasks.js';

export interface StartOptions {
  developer: Developer;
  /** The person confirmed that the task stops being of its assignee. */
  take: boolean;
  output: Output;
}

/** Puts a task in progress for the developer, unless something must be decided first. */
export function startTask(name: string, folder: string, { developer, take, output }: StartOptions): void {
  if (!developer.known) {
    throw new Error('This clone does not say who works in it. Run "npx --no guild identity <id>" first');
  }
  const own = `@${developer.id}`;
  let confirmed: string | undefined;
  change(
    folder,
    (place) => {
      const task = findTask(tasksIn(place), name);
      if (isStatus(task.status, 'Done')) throw new Error(`${task.id} is finished. New work needs another task`);
      if (openQuestions(task, place) > 0) {
        throw new Error(`${task.id} has an open functional question, so nobody can start it. Read it in ${task.file}`);
      }
      const others = task.assignees.filter((assignee) => plain(assignee) !== plain(own));
      const holders = others.join(', ');
      // The person confirmed it for the first one, and another attempt can find a different one.
      confirmed ??= holders;
      if (others.length > 0 && (!take || holders !== confirmed)) {
        throw new Error(`${task.id} is of ${holders}. To take it, confirm it with the person and add --take`);
      }
      const said = { code: 0, out: `${task.id} is in progress for ${own}. Its branch is ${branchOf(task)}\n`, err: '' };
      const isMine = others.length === 0 && task.assignees.length > 0;
      if (isMine && isStatus(task.status, 'In Progress')) return said;

      // Backlog.md asks for a confirmation also when the assignee stays the same.
      const args = ['task', 'edit', task.id, '--status', 'In Progress', ...(isMine ? [] : ['--assignee', own])];
      let result = backlog(args, place);
      // Backlog.md asks for the version of the assignment that is replaced, and this one was just read.
      const [, version] = /--take-over (\S+)/.exec(result.out + result.err) ?? [];
      if (result.code !== 0 && version && take) result = backlog([...args, '--take-over', version], place);
      return result.code === 0 ? said : result;
    },
    { output },
  );
}

function openQuestions({ id }: Task, place: string): number {
  const { code, out, err } = backlog(['task', 'view', id, '--json'], place);
  if (code !== 0) throw new Error(`Backlog.md could not read ${id}: ${(err || out).trim()}`);
  return (JSON.parse(out) as { task: { openQuestionCount: number } }).task.openQuestionCount;
}

const plain = (assignee: string): string => assignee.replace(/^@/, '').toLowerCase();

interface PullRequest {
  headRefName: string;
  baseRefName: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  mergedAt: string | null;
  url: string;
  isCrossRepository: boolean;
}

export interface SyncOptions {
  output: Output;
  gh?: GitHub;
  /** Moment when it stops waiting for the remote and for GitHub, in milliseconds. */
  deadline?: number;
  /** Receives why the main checkout is not current, or nothing when it is. */
  onMain?: (problem: string | undefined) => void;
}

/** Brings the last version of the board and moves to Done the tasks whose pull request was merged. */
export function syncTasks(folder: string, { output, gh = runGitHub, deadline, onMain }: SyncOptions): void {
  const { branch } = boardFolder(folder);
  change(
    folder,
    (place) => {
      // A person can merge the pull request of a task that waits for something else.
      const open = tasksIn(place).filter(({ status }) => ['In Progress', 'Blocked'].some((name) => isStatus(status, name)));
      const pulls = open.length > 0 ? pullRequests(gh, folder, deadline) : [];
      const merged = open.flatMap((task) => {
        const url = mergeOf(task, pulls, branch);
        return url ? [{ task, url }] : [];
      });
      let out = '';
      let err = '';
      for (const { task, url } of merged) {
        // The merge decides, also when somebody did not check a criterion.
        const result = backlog(['task', 'edit', task.id, '--status', 'Done', '--force', '--add-ref', url], place);
        if (result.code === 0) out += `${task.id} is Done: ${url}\n`;
        // One task that Backlog.md cannot change must not stop the others.
        else err += `guild: ${task.id} was merged and could not move to Done: ${(result.err || result.out).trim()}\n`;
      }
      return { code: 0, out, err };
    },
    { output, ...(deadline !== undefined && { deadline }), ...(onMain && { onMain }) },
  );
}

/** Reads the last pull requests, because one question for each task would be slow. */
function pullRequests(gh: GitHub, folder: string, deadline?: number): PullRequest[] {
  const fields = 'headRefName,baseRefName,state,mergedAt,url,isCrossRepository';
  const args = ['pr', 'list', '--state', 'all', '--limit', '200', '--json', fields];
  const answer = gh(args, folder, deadline === undefined ? undefined : timeLeft(deadline));
  // Anybody can give the name of a task to a branch of a fork.
  return (JSON.parse(answer) as PullRequest[]).filter(({ isCrossRepository }) => !isCrossRepository);
}

/** The pull request that ended a task. One from before its last start is of an earlier work. */
function mergeOf(task: Task, pulls: readonly PullRequest[], main: string): string | undefined {
  const own = pulls.filter(({ headRefName }) => headRefName.toLowerCase() === branchOf(task));
  if (own.some(({ state }) => state === 'OPEN')) return undefined;
  const { started } = task;
  return own.find(
    ({ baseRefName, mergedAt }) =>
      baseRefName === main && mergedAt && (!started || new Date(mergedAt) > started),
  )?.url;
}

/** Runs an action that reads the tasks again in each attempt, so it never replaces what it did not see. */
function change(folder: string, action: (place: string) => Result, options: ChangeOptions): void {
  const code = changeBoard(folder, action, { ...options, rereads: true });
  if (code !== 0) throw new Error('Backlog.md did not make the change');
}

export interface SessionBoard {
  /** Folder with the current version of the tasks. Absent when this clone has never read them. */
  tasks?: string;
  /** Tasks of the developer. Absent when they are not known or do not fit. */
  inProgress?: { id: string; title: string }[];
  /** Why the version can be old. */
  old?: string;
  /** Why the main checkout is not in the last version of the main branch. */
  main?: string;
  /** What the developer must know, such as where the files of an interrupted command are. */
  notice?: string;
}

export interface SessionOptions {
  developer: Developer;
  gh?: GitHub;
  /** Longest wait for everything, in milliseconds. */
  timeout?: number;
}

/** The board for a new session, or undefined when the project has none. A failure never stops the session. */
export function boardForSession(
  folder: string,
  { developer, gh = runGitHub, timeout = 10_000 }: SessionOptions,
): SessionBoard | undefined {
  const deadline = Date.now() + timeout;
  let place: string;
  try {
    if (!hasBoard(folder)) return undefined;
    place = boardFolder(folder).path;
  } catch {
    return undefined;
  }

  const found: SessionBoard = {};
  let notice = '';
  try {
    const output = { out: () => {}, err: (text: string) => void (notice += text) };
    const onMain = (problem: string | undefined): void => {
      if (problem === undefined) delete found.main;
      else found.main = problem;
    };
    syncTasks(folder, { output, gh, deadline, onMain });
  } catch (error) {
    found.old = (error as Error).message;
  }
  if (notice !== '') found.notice = notice.trim();
  try {
    const tasks = existsSync(place) ? tasksFolder(place) : undefined;
    if (!tasks) return found;
    found.tasks = tasks;
    found.inProgress = tasksIn(place)
      .filter(({ status }) => isStatus(status, 'In Progress'))
      .filter(({ assignees }) => assignees.some((assignee) => developer.id !== undefined && plain(assignee) === plain(developer.id)))
      .map(({ id, title }) => ({ id, title }));
  } catch (error) {
    // Another session can be replacing the folder.
    found.old ??= (error as Error).message;
  }
  return found;
}

/** Looks only in this machine, so a project without a board does not wait for the remote. */
function hasBoard(folder: string): boolean {
  const profile = parseProfile(readFileSync(findProject(folder).profile, 'utf8'));
  const { current } = repositoryOf(folder);
  const main = settingsInMain(current, profile);
  return main === undefined ? settingsHere(current) !== undefined : main !== null;
}
