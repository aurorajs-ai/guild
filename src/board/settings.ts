import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathInside } from '../install/installation.js';
import type { Profile } from '../profile/parse.js';

/** Settings of Backlog.md in the root of a project. */
export const CONFIG = 'backlog.config.yml';

/** Backlog.md takes the last one as the end of a task. */
export const STATUSES = ['To Do', 'Queued', 'In Progress', 'Blocked', 'Done'];

/** Whether the project keeps its tasks beside its code, which is the only case that Guild supports. */
export function supportsBoard({ repos }: Profile): boolean {
  return repos?.length === 1 && pathInside(repos[0]?.path ?? '') === '.';
}

/** Path of the settings of the board that a repository has, from its root. */
export function settingsIn(repository: string): string | undefined {
  return [CONFIG, 'backlog/config.yml', '.backlog/config.yml'].find((file) => existsSync(join(repository, file)));
}

/** Settings of a new board, with one line for each value, as Backlog.md writes them. */
export function newSettings(project: string): string {
  const list = (values: readonly string[]): string => `[${values.map((value) => `"${value}"`).join(', ')}]`;
  return `project_name: ${JSON.stringify(project)}
default_status: "To Do"
statuses: ${list(STATUSES)}
labels: []
date_format: "yyyy-mm-dd"
task_prefix: "t"
backlog_directory: "backlog"
# Guild makes the commits, and the copies of the tasks in other branches are old.
auto_commit: false
check_active_branches: false
remote_operations: true
# The format that the fixed version of Backlog.md writes. Without it, Backlog.md changes this file.
backlog_data_version: "v2.0.2"
`;
}
