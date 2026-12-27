import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runProgram } from '../github.js';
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

/** Where Backlog.md looks for its settings. */
const PLACES = [CONFIG, ...['backlog', '.backlog'].flatMap((folder) => [`${folder}/config.yml`, `${folder}/config.yaml`])];

export interface Settings {
  /** Path from the root of the repository. */
  file: string;
  text: string;
}

/** The settings of the board in the files of a checkout. */
export function settingsHere(repository: string): Settings | undefined {
  const file = PLACES.find((place) => existsSync(join(repository, place)));
  return file === undefined ? undefined : { file, text: readFileSync(join(repository, file), 'utf8') };
}

/**
 * The settings of the board in the main branch of the remote, as the last fetch left it. They are the ones that
 * count. Null when that branch has none, and undefined when this clone does not know the branch.
 */
export function settingsInMain(repository: string, profile: Profile): Settings | null | undefined {
  const branch = profile.repos?.[0]?.branch;
  if (!branch) return undefined;
  const ref = `refs/remotes/origin/${branch}`;
  try {
    runProgram('git', ['rev-parse', '--verify', '--quiet', ref], repository);
  } catch {
    return undefined;
  }
  const found = runProgram('git', ['ls-tree', '--name-only', '-z', ref, '--', ...PLACES], repository).split('\0');
  const file = PLACES.find((place) => found.includes(place));
  return file === undefined ? null : { file, text: runProgram('git', ['show', `${ref}:${file}`], repository) };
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
# The values that Backlog.md 1 adds when Claude Code starts it as a server, and then the file looks edited.
max_column_width: 80
auto_open_browser: true
default_port: 6420
bypass_git_hooks: false
active_branch_days: 30
`;
}
