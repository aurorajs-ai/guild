import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import type { SessionBoard } from './board/state.js';
import type { Developer } from './check/identity.js';
import { pathInside } from './install/installation.js';
import { findProject, repositoryOf } from './profile/find.js';
import { missingValues } from './profile/missing.js';
import { parseProfile, type Port, type Repository } from './profile/parse.js';
import { numberOf, portsOf } from './worktree/ports.js';

/** Claude Code replaces a longer text with its beginning, and does not ask Claude to read the rest. */
const LIMIT = 10_000;

/** The missing values that the context gives; `/guild-setup` asks for the others. */
const GIVEN = /^(project\.language|triage\..+|architecture\.needsApproval|security\.surface|repos.*)$/;

/**
 * Writes the values of the profile that the method uses, for a session in this folder. The keys are those of
 * the profile. `message` is the text that Claude receives before them, and counts for the limit.
 */
export function sessionContext(
  folder: string,
  developer: Developer,
  { message = '', board }: { message?: string; board?: SessionBoard | undefined } = {},
): string {
  const { root, profile: file, repo: only } = findProject(folder);
  const { current } = repositoryOf(folder);
  const profile = parseProfile(readFileSync(file, 'utf8'));
  const place = repositoryOf(root).main;

  const isGiven = ({ id }: { id: string }): boolean => !only || id === only;
  const describe = ({ id, path, branch, commands, ports }: Repository) => {
    const inside = path ? pathInside(path) : undefined;
    // In a worktree the files are not in the main checkout.
    const here = only !== undefined || inside === '.';
    return {
      id,
      folder: here ? current : inside === undefined ? null : join(place, inside),
      branch: branch ?? null,
      commands: commands ?? null,
      ports: portsHere(ports ?? null, here ? current : undefined),
    };
  };

  const values = {
    project: { language: profile.project?.language ?? null },
    triage: profile.triage ?? null,
    architecture: { needsApproval: profile.architecture?.needsApproval ?? null },
    security: { surface: profile.security?.surface ?? null },
    developer: developer.known ? developer.id : null,
    repos: (profile.repos ?? []).filter(isGiven).map(describe),
    ...(board && { board }),
    missing: missingValues(profile)
      .filter(({ key, repo }) => GIVEN.test(key) && (!repo || isGiven({ id: repo })))
      .map(({ key, owner }) => ({ key, owner: owner ?? null })),
  };
  const text =
    `Values of the Guild profile of this project, from ${file}. An empty list means that there are none, and ` +
    '"missing" names the values without an answer and who must give it.' +
    (board
      ? ' "board" has the folder with the current tasks and those that the developer has in progress; the copies of ' +
        'the tasks in other folders are old, and "old" says why the current ones can also be. Tell the developer what ' +
        '"notice" says. "main" says why the main checkout does not have the last version of the main branch.'
      : '') +
    '\n\n' +
    stringify(values, { lineWidth: 0 });
  // The bootstrap writes an empty line between both texts.
  if (`${message}\n\n${text}`.length <= LIMIT) return text;
  // The method needs the values of the profile more than the list, which Claude can read in the folder.
  if (board?.inProgress) {
    const { inProgress: _, ...rest } = board;
    return sessionContext(folder, developer, { message, board: rest });
  }
  return (
    'The values of the Guild profile of this project are too long to appear here, and none is shown. ' +
    `The method needs them before any change. They are in ${file}` +
    (only ? `, and this repository is "${only}".` : '.') +
    (board?.tasks ? ` The current tasks are in ${board.tasks}.` : '')
  );
}

/** The ports of the checkout of the session, or the usual ones of a repository that is in another folder. */
function portsHere(ports: Port[] | null, checkout: string | undefined): Port[] | null {
  if (ports === null || checkout === undefined) return ports;
  try {
    return portsOf(numberOf(checkout, ports), ports);
  } catch {
    // Without a free number, `guild start` explains it. The others must not be used here.
    return null;
  }
}
