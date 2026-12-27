import { parse } from 'yaml';
import { hasProgram, PROGRAM } from '../board/programs.js';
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
  if (hasProgram(file, text)) {
    return [{ message: `Remove ${PROGRAM} from ${file}, because it would run a program on the machine of each person` }];
  }
  let values: { statuses?: unknown; check_active_branches?: unknown } | null;
  try {
    // Backlog.md accepts a repeated key.
    values = parse(text, { uniqueKeys: false }) as typeof values;
  } catch {
    return [{ message: `${file} is not valid YAML` }];
  }
  const statuses = values?.statuses;
  // Backlog.md does not distinguish the case.
  const found = (Array.isArray(statuses) ? statuses : []).map((status) => String(status).toLowerCase());
  const absent = STATUSES.filter((status) => !found.includes(status.toLowerCase()));
  if (absent.length > 0) return [{ message: `Add these statuses in ${file}: ${absent.join(', ')}` }];
  if (found.at(-1) !== 'done') {
    return [{ message: `Done must be the last status in ${file}, because Backlog.md ends a task there` }];
  }
  if (values?.check_active_branches !== false) {
    return [
      {
        message:
          `check_active_branches must be false in ${file}. If not, an old copy of a task in another branch can ` +
          'replace the shared one',
        command: 'npx --no guild board run config set checkActiveBranches false',
      },
    ];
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
