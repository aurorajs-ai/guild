import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { applyChanges } from '../install/changes.js';
import { clonesOf } from '../install/installation.js';
import { hasGuildFiles } from '../install/owned-files.js';
import { findProject, repositoryOf } from '../profile/find.js';
import { parseProfile } from '../profile/parse.js';

/** The team member who works in a clone. */
export interface Developer {
  /** Absent when the clone has no recorded identity. */
  id?: string;
  /** Whether the person is in the team. */
  known: boolean;
}

/** Reads who works in a clone. Its worktrees share the identity, because Git does not copy the file. */
export function developerOf(folder: string, team: readonly string[]): Developer {
  const file = localFile(repositoryOf(folder).main);
  if (!existsSync(file)) return { known: false };
  let id: unknown;
  try {
    id = (parse(readFileSync(file, 'utf8')) as { developer?: unknown } | null)?.developer;
  } catch {
    // The command that records the identity also repairs the file.
    return { known: false };
  }
  return typeof id === 'string' ? { id, known: team.includes(id) } : { known: false };
}

/**
 * Records who works in the clones of a project that are on this machine. It skips a clone without the files
 * of Guild, because nothing there tells Git to ignore the identity.
 */
export function setDeveloper(folder: string, id: string): { skipped: string[] } {
  const project = findProject(folder);
  const profile = parseProfile(readFileSync(project.profile, 'utf8'));
  const team = (profile.team ?? []).map((person) => person.id);
  if (!team.includes(id)) throw new Error(`"${id}" is not in the team: ${team.join(', ')}`);

  const root = repositoryOf(project.root).main;
  const content = stringify({ developer: id });
  const clones = [root, ...clonesOf(root, profile).map(({ path }) => join(root, path))];
  const skipped = clones.filter((clone) => !hasGuildFiles(clone));
  applyChanges(
    root,
    clones
      .filter((clone) => !skipped.includes(clone))
      .map((clone) => ({ path: localFile(clone), content })),
  );
  // The link of a repository can declare a coordination repository that does not contain it.
  const { main } = repositoryOf(folder);
  if (!clones.includes(main)) {
    if (hasGuildFiles(main)) applyChanges(main, [{ path: localFile(main), content }]);
    else skipped.push(main);
  }
  return { skipped };
}

function localFile(repository: string): string {
  return join(repository, '.guild', 'local.yaml');
}
