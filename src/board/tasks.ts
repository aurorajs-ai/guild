import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { boardFiles } from './folder.js';

/** What Guild reads of a task. Backlog.md writes it. */
export interface Task {
  id: string;
  title: string;
  status: string;
  assignees: string[];
  labels: string[];
  /** Last time that the task moved to In Progress. */
  started?: Date;
  /** Path of its file. */
  file: string;
}

/** The folder of the tasks in a checkout with a board. */
export function tasksFolder(place: string): string | undefined {
  return boardFiles(place)
    .map((name) => join(place, name))
    .filter((path) => statSync(path).isDirectory())
    .map((path) => join(path, 'tasks'))[0];
}

/** Reads the tasks of a checkout. A file that is not a task is ignored, as Backlog.md does. */
export function tasksIn(place: string): Task[] {
  const folder = tasksFolder(place);
  if (!folder || !existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.md'))
    .flatMap((name) => taskIn(join(folder, name)) ?? []);
}

function taskIn(file: string): Task | undefined {
  const [, header] = /^\uFEFF?---\r?\n([^]*?)\r?\n---/.exec(readFileSync(file, 'utf8')) ?? [];
  let values: Record<string, unknown> | null;
  try {
    values = parse(header ?? '') as Record<string, unknown> | null;
  } catch {
    return undefined;
  }
  if (values?.id === undefined) return undefined;
  const history = (values.workflow_history ?? []) as { at?: string; status?: string }[];
  const started = history.filter(({ status }) => isStatus(status, 'In Progress')).at(-1)?.at;
  return {
    id: String(values.id),
    title: String(values.title ?? ''),
    status: String(values.status ?? ''),
    assignees: textsOf(values.assignee),
    labels: textsOf(values.labels),
    ...(started !== undefined && { started: new Date(started) }),
    file,
  };
}

const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value : value ? [value] : []).map(String);

/** Finds a task by its identifier, in any case, or only by its number. */
export function findTask(tasks: readonly Task[], name: string): Task {
  const wanted = name.toLowerCase();
  const found = tasks.find(({ id }) => {
    const own = id.toLowerCase();
    return own === wanted || own.slice(own.lastIndexOf('-') + 1) === wanted;
  });
  if (!found) throw new Error(`There is no task ${name} on the board`);
  return found;
}

/** Backlog.md does not distinguish the case of a status. */
export function isStatus(status: string | undefined, name: string): boolean {
  return status?.toLowerCase() === name.toLowerCase();
}

/** Branch where the work of a task goes. */
export function branchOf({ id }: Task): string {
  return `task/${id.toLowerCase()}`;
}
