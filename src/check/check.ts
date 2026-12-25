import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clonesOf } from '../install/installation.js';
import type { GitHub } from '../github.js';
import { PACKAGE_FOLDER, packageVersion } from '../package.js';
import { findProject, repositoryOf } from '../profile/find.js';
import { missingValues, type MissingValue } from '../profile/missing.js';
import { parseProfile } from '../profile/parse.js';
import { boardState, type BoardState } from './board.js';
import { claudeIn, claudeProblems } from './claude.js';
import { developerOf, type Developer } from './identity.js';
import {
  guildProblems,
  installCommand,
  npmToolProblems,
  repositoryProblems,
  type ToolProblem,
} from './tools.js';

/** The result of `guild check`. Its JSON is an interface for other programs. */
export interface Readiness {
  /** Whether every checked repository is ready. */
  ready: boolean;
  repositories: { id: string; ready: boolean }[];
  tools: ToolProblem[];
  /** Each value with the command that resolves it. */
  missing: (MissingValue & { command: string })[];
  board: BoardState;
  /** It does not change `ready`: it says who works here, not whether the project can work. */
  developer: Developer;
  /** Identifiers that `guild identity` accepts. */
  team: string[];
}

/**
 * Checks the project that a folder belongs to, or only one of its repositories. Without `gh` it asks nothing to
 * GitHub, as when a session starts.
 */
export async function check(folder: string, only?: string, gh?: GitHub): Promise<Readiness> {
  const { root, profile: file } = findProject(folder);
  const { current, main } = repositoryOf(folder);
  const profile = parseProfile(readFileSync(file, 'utf8'));

  const ids = (profile.repos ?? []).map(({ id }) => id);
  if (only !== undefined && !ids.includes(only)) {
    throw new Error(`"${only}" is not a repository of the project: ${ids.join(', ')}`);
  }
  const affects = (repo: string | undefined, id: string): boolean => !repo || repo === id;
  const isChecked = ({ repo }: { repo?: string }): boolean => !only || affects(repo, only);

  // The clones are inside the main checkout, and the profile can come from a worktree.
  const place = repositoryOf(root).main;
  const clones = clonesOf(place, profile).map(({ id, path }) => ({ id, path: join(place, path) }));
  const tools = [
    ...repositoryProblems(place, profile),
    ...guildProblems({ installed: packageVersion(), current, root, clones }),
    ...npmToolProblems(PACKAGE_FOLDER, installCommand(current)),
    ...(await claudeProblems(claudeIn(current), [current, main])),
  ].filter(isChecked);
  const missing = missingValues(profile)
    .filter(isChecked)
    .map((value) => ({ ...value, command: ['/guild-setup', value.repo].filter(Boolean).join(' ') }));

  const board = boardState(root, profile, gh);
  const repositories = ids
    .filter((id) => !only || id === only)
    .map((id) => ({
      id,
      ready:
        board.problems.length === 0 && ![...tools, ...missing].some(({ repo }) => affects(repo, id)),
    }));
  const team = (profile.team ?? []).map(({ id }) => id);
  return {
    ready: repositories.length > 0 && repositories.every(({ ready }) => ready),
    repositories,
    tools,
    missing,
    board,
    developer: developerOf(folder, team),
    team,
  };
}
