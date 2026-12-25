import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { settingsIn, STATUSES, supportsBoard } from '../board/settings.js';
import type { GitHub } from '../github.js';
import type { Profile } from '../profile/parse.js';

/** What `guild check` says of the board. */
export interface BoardState {
  /** Without a solution, nobody can work with the tasks. */
  problems: { message: string; command?: string }[];
  /** They do not say that something is wrong. */
  notes: string[];
}

/** Checks the board of a repository and, when it receives `gh`, whether its main branch is protected. */
export function boardState(repository: string, profile: Profile, gh?: GitHub): BoardState {
  if (!supportsBoard(profile)) return { problems: [], notes: [] };
  const branch = profile.repos?.[0]?.branch;
  return {
    problems: settingsProblems(repository),
    // A branch without an answer is already in the missing data.
    notes: gh && branch ? protectionNotes(repository, branch, gh) : [],
  };
}

function settingsProblems(repository: string): BoardState['problems'] {
  const file = settingsIn(repository);
  if (!file) return [{ message: 'The project has no board', command: 'npx --no guild init' }];

  let statuses: unknown;
  try {
    statuses = (parse(readFileSync(join(repository, file), 'utf8')) as { statuses?: unknown } | null)?.statuses;
  } catch {
    return [{ message: `${file} is not valid YAML` }];
  }
  const found = Array.isArray(statuses) ? statuses : [];
  const absent = STATUSES.filter((status) => !found.includes(status));
  if (absent.length > 0) return [{ message: `Add these statuses in ${file}: ${absent.join(', ')}` }];
  if (found.at(-1) !== STATUSES.at(-1)) {
    return [{ message: `Done must be the last status in ${file}, because Backlog.md ends a task there` }];
  }
  return [];
}

/** GitHub does not say whether each person of the team can push to a protected branch. */
function protectionNotes(repository: string, branch: string, gh: GitHub): string[] {
  try {
    const answer = gh(['api', `repos/{owner}/{repo}/branches/${encodeURIComponent(branch)}`], repository);
    if (!(JSON.parse(answer) as { protected?: boolean }).protected) return [];
    return [`GitHub says that ${branch} is protected. The team must be able to push to it without a pull request`];
  } catch (error) {
    return [`The protection of ${branch} was not checked: ${(error as Error).message}`];
  }
}
