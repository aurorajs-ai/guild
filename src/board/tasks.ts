import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { boardFiles, tasksFolderIn } from './folder.js';
import { CONFIG } from './settings.js';

/** What Guild reads of a task. Backlog.md writes it. */
export interface Task {
  id: string;
  title: string;
  status: string;
  assignees: string[];
  /** Last time that the task moved to In Progress. */
  started?: Date;
  /** Path of its file. */
  file: string;
}

/** The folder of the tasks in a checkout with a board. It does not exist until somebody creates the first one. */
export function tasksFolder(place: string): string | undefined {
  const [found] = boardFiles(place)
    .map((name) => join(place, name))
    .filter((path) => statSync(path).isDirectory())
    .map((path) => join(path, 'tasks'))
    // A folder with the other name can be code of the project.
    .sort((one, other) => Number(existsSync(other)) - Number(existsSync(one)));
  if (found) return found;
  const settings = join(place, CONFIG);
  if (!existsSync(settings)) return undefined;
  return join(place, tasksFolderIn(readFileSync(settings, 'utf8')) ?? 'backlog', 'tasks');
}

/** Reads the tasks of a checkout. What is not a task is ignored, so it does not hide the others. */
export function tasksIn(place: string): Task[] {
  const folder = tasksFolder(place);
  if (!folder || !existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.md') && statSync(join(folder, name)).isFile())
    .flatMap((name) => taskIn(join(folder, name)) ?? []);
}

function taskIn(file: string): Task | undefined {
  const [, header] = /^\uFEFF?---\r?\n([^]*?)\r?\n---/.exec(readFileSync(file, 'utf8')) ?? [];
  const values = header === undefined ? undefined : valuesOf(header);
  if (values?.id === undefined) return undefined;
  const history = (Array.isArray(values.workflow_history) ? values.workflow_history : []) as ({
    at?: string;
    status?: string;
  } | null)[];
  const started = history.filter((entry) => isStatus(entry?.status, 'In Progress')).at(-1)?.at;
  return {
    id: String(values.id),
    title: String(values.title ?? ''),
    status: String(values.status ?? ''),
    assignees: textsOf(values.assignee),
    ...(started !== undefined && { started: new Date(started) }),
    file,
  };
}

export function valuesOf(header: string): Record<string, unknown> | undefined {
  // Backlog.md accepts a name without quotes, which is not valid YAML.
  const quoted = header.replace(/(?<=^assignee:.*|^\s*- *)(?<!['"\w])@[\w.-]+/gm, '"$&"');
  for (const text of [header, quoted]) {
    try {
      const values: unknown = parse(text, { uniqueKeys: false });
      if (values !== null && typeof values === 'object') return values as Record<string, unknown>;
    } catch {
      // The other text can be valid.
    }
  }
  return undefined;
}

const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value : value ? [value] : []).map(String);

/** Finds a task by its identifier, in any case, or only by its number. */
export function findTask(tasks: readonly Task[], name: string): Task {
  // A project can write its numbers with zeros before them.
  const plain = (id: string): string => id.toLowerCase().replace(/(^|-)0+(?=\d)/, '$1');
  const wanted = plain(name);
  const found = tasks.find(({ id }) => {
    const own = plain(id);
    return own === wanted || own.slice(own.lastIndexOf('-') + 1) === wanted;
  });
  if (!found) throw new Error(`There is no task ${name} on the board that Guild can read`);
  return found;
}

/** Backlog.md does not distinguish the case of a status. */
export function isStatus(status: string | undefined, name: string): boolean {
  return typeof status === 'string' && status.toLowerCase() === name.toLowerCase();
}

/** Branch where the work of a task goes. */
export function branchOf({ id }: Task): string {
  return `task/${id.toLowerCase()}`;
}
