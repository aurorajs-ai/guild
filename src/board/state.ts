import { existsSync } from 'node:fs';
import type { Developer } from '../check/identity.js';
import type { Output } from '../cli.js';
import { runGitHub, type GitHub } from '../github.js';
import { boardFolder } from './folder.js';
import { backlog, changeBoard, type Result } from './run.js';
import { branchOf, findTask, isStatus, tasksFolder, tasksIn, type Task } from './tasks.js';

/** Label of a task with a functional question that nobody has answered. */
const OPEN_QUESTIONS = 'open-questions';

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
  change(
    folder,
    (place) => {
      const task = findTask(tasksIn(place), name);
      if (isStatus(task.status, 'Done')) throw new Error(`${task.id} is finished. New work needs another task`);
      if (task.labels.includes(OPEN_QUESTIONS)) {
        throw new Error(`${task.id} has an open functional question, so nobody can start it. Read it in ${task.file}`);
      }
      const others = task.assignees.filter((assignee) => assignee !== own);
      if (others.length > 0 && !take) {
        throw new Error(`${task.id} is of ${others.join(', ')}. To take it, confirm it with the person and add --take`);
      }
      const said = { code: 0, out: `${task.id} is in progress for ${own}. Its branch is ${branchOf(task)}\n`, err: '' };
      const isMine = others.length === 0 && task.assignees.includes(own);
      if (isMine && isStatus(task.status, 'In Progress')) return said;

      // Backlog.md asks for a confirmation also when the assignee stays the same.
      const args = ['task', 'edit', task.id, '--status', 'In Progress', ...(isMine ? [] : ['--assignee', own])];
      let result = backlog(args, place);
      // Backlog.md asks for the version of the assignment that is replaced, and this one was just read.
      const [, version] = /--take-over (\S+)/.exec(result.out + result.err) ?? [];
      if (result.code !== 0 && version && take) result = backlog([...args, '--take-over', version], place);
      return result.code === 0 ? said : result;
    },
    output,
  );
}

interface PullRequest {
  headRefName: string;
  baseRefName: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  mergedAt: string | null;
  url: string;
}

export interface SyncOptions {
  output: Output;
  gh?: GitHub;
  /** Longest wait for the remote, in milliseconds. */
  timeout?: number;
}

/** Brings the last version of the board and moves to Done the tasks whose pull request was merged. */
export function syncTasks(folder: string, { output, gh = runGitHub, timeout }: SyncOptions): void {
  const { branch } = boardFolder(folder);
  change(
    folder,
    (place) => {
      // A person can merge the pull request of a task that waits for something else.
      const open = tasksIn(place).filter(({ status }) => ['In Progress', 'Blocked'].some((name) => isStatus(status, name)));
      const pulls = open.length > 0 ? pullRequests(gh, folder) : [];
      const merged = open.flatMap((task) => {
        const url = mergeOf(task, pulls, branch);
        return url ? [{ task, url }] : [];
      });
      for (const { task, url } of merged) {
        // The merge decides, also when somebody did not check a criterion.
        const result = backlog(['task', 'edit', task.id, '--status', 'Done', '--force', '--add-ref', url], place);
        if (result.code !== 0) return result;
      }
      return { code: 0, out: merged.map(({ task, url }) => `${task.id} is Done: ${url}\n`).join(''), err: '' };
    },
    output,
    timeout,
  );
}

/** Reads the last pull requests, because one question for each task would be slow. */
function pullRequests(gh: GitHub, folder: string): PullRequest[] {
  const fields = 'headRefName,baseRefName,state,mergedAt,url';
  return JSON.parse(gh(['pr', 'list', '--state', 'all', '--limit', '200', '--json', fields], folder)) as PullRequest[];
}

/** The pull request that ended a task. One from before its last start is of an earlier work. */
function mergeOf(task: Task, pulls: readonly PullRequest[], main: string): string | undefined {
  const own = pulls.filter(({ headRefName }) => headRefName.toLowerCase() === branchOf(task));
  if (own.some(({ state }) => state === 'OPEN')) return undefined;
  const { started } = task;
  return own.find(
    ({ state, baseRefName, mergedAt }) =>
      state === 'MERGED' && baseRefName === main && mergedAt && (!started || new Date(mergedAt) > started),
  )?.url;
}

/** Runs an action that reads the tasks again in each attempt, so it never replaces what it did not see. */
function change(folder: string, action: (place: string) => Result, output: Output, timeout?: number): void {
  const code = changeBoard(folder, action, { output, rereads: true, ...(timeout && { timeout }) });
  if (code !== 0) throw new Error('Backlog.md did not make the change');
}

export interface SessionBoard {
  /** Folder with the current version of the tasks. */
  tasks: string;
  inProgress: { id: string; title: string }[];
  /** Why the version can be old. */
  old?: string;
}

/** The board for a new session, or undefined when the project has none. A failure never stops the session. */
export function boardForSession(
  folder: string,
  { developer, gh, timeout = 5000 }: { developer: Developer; gh?: GitHub; timeout?: number },
): SessionBoard | undefined {
  let place: string;
  try {
    place = boardFolder(folder).path;
  } catch {
    return undefined;
  }
  let old: string | undefined;
  try {
    syncTasks(folder, {
      output: { out: () => {}, err: () => {} },
      gh: gh ?? ((args, where) => runGitHub(args, where, timeout)),
      timeout,
    });
  } catch (error) {
    old = (error as Error).message;
  }
  const tasks = existsSync(place) ? tasksFolder(place) : undefined;
  if (!tasks) return undefined;
  return {
    tasks,
    inProgress: tasksIn(place)
      .filter(({ status, assignees }) => isStatus(status, 'In Progress') && assignees.includes(`@${developer.id}`))
      .map(({ id, title }) => ({ id, title })),
    ...(old !== undefined && { old }),
  };
}
