import { parse } from 'yaml';
import { settingsHere, settingsInMain, STATUSES, supportsBoard } from '../board/settings.js';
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
    problems: settingsProblems(repository, profile),
    // A branch without an answer is already in the missing data.
    notes: gh && branch ? protectionNotes(repository, branch, gh) : [],
  };
}

function settingsProblems(repository: string, profile: Profile): BoardState['problems'] {
  const here = settingsHere(repository);
  const main = settingsInMain(repository, profile);
  if (main === null && here) {
    return [{ message: `${here.file} is not in ${profile.repos?.[0]?.branch} yet. Merge it, because the board is there` }];
  }
  const settings = main ?? here;
  if (!settings) return [{ message: 'The project has no board', command: 'npx --no guild init' }];

  const { file, text } = settings;
  let statuses: unknown;
  try {
    // Backlog.md accepts a repeated key.
    statuses = (parse(text, { uniqueKeys: false }) as { statuses?: unknown } | null)?.statuses;
  } catch {
    return [{ message: `${file} is not valid YAML` }];
  }
  // Backlog.md does not distinguish the case.
  const found = (Array.isArray(statuses) ? statuses : []).map((status) => String(status).toLowerCase());
  const absent = STATUSES.filter((status) => !found.includes(status.toLowerCase()));
  if (absent.length > 0) return [{ message: `Add these statuses in ${file}: ${absent.join(', ')}` }];
  if (found.at(-1) !== 'done') {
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
