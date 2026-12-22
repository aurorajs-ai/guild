import { existsSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep, win32 } from 'node:path';
import { stringify } from 'yaml';
import { packageVersion, TEMPLATES } from '../package.js';
import type { Profile } from '../profile/parse.js';
import type { FileChange } from './changes.js';
import { ownedFileChanges } from './owned-files.js';
import {
  withClaudeSettings,
  withGitignoreBlock,
  withGuildDependency,
  withMethodReference,
} from './shared-files.js';

export interface Installation {
  changes: FileChange[];
  /** Paths of the repositories that receive Guild, starting with the one of the profile. */
  installed: string[];
  /** Identifiers of the repositories of the profile that are not on this machine. */
  notCloned: string[];
}

/** Calculates the files of Guild in the repository of the profile and in each cloned repository. */
export function installation(root: string, profile: Profile): Installation {
  const nested = nestedRepositories(profile);
  const paths = nested.flatMap(({ path }) => path ?? []);
  const cloned = clonesOf(root, profile);

  return {
    changes: [
      ...repositoryChanges(root, paths),
      ...cloned.flatMap(({ id, path }) => [
        ...repositoryChanges(join(root, path), []),
        ...linkChanges(root, join(root, path), id),
      ]),
    ],
    installed: ['.', ...cloned.map(({ path }) => path)],
    notCloned: nested.filter((repo) => !cloned.some(({ id }) => id === repo.id)).map(({ id }) => id),
  };
}

/** Lists the nested repositories of a project that are on this machine. */
export function clonesOf(root: string, profile: Profile): { id: string; path: string }[] {
  return nestedRepositories(profile).flatMap(({ id, path }) =>
    path && existsSync(join(root, path, '.git')) ? [{ id, path }] : [],
  );
}

function nestedRepositories(profile: Profile): { id: string; path: string | undefined }[] {
  return (profile.repos ?? [])
    .map(({ id, path }) => ({ id, path: path ? pathInside(path) : undefined }))
    .filter(({ path }) => path !== '.');
}

/** Normalizes the path of a repository; undefined when it is not a place inside the project. */
export function pathInside(path: string): string | undefined {
  // A line break would add rules to .gitignore.
  if (/\p{Cc}/u.test(path)) return undefined;
  if (posix.isAbsolute(path) || win32.isAbsolute(path)) return undefined;
  const normal = posix.normalize(path.replaceAll('\\', '/')).replace(/\/$/, '');
  return normal === '..' || normal.startsWith('../') ? undefined : normal;
}

function repositoryChanges(repository: string, nested: readonly string[]): FileChange[] {
  const version = packageVersion();
  const shared = (name: string, change: (text: string | undefined) => string): FileChange => {
    const path = join(repository, name);
    try {
      return { path, content: change(existsSync(path) ? readFileSync(path, 'utf8') : undefined) };
    } catch (error) {
      throw new Error(`${path} ${(error as Error).message}`, { cause: error });
    }
  };
  return [
    ...ownedFileChanges(repository, TEMPLATES, version),
    shared('package.json', (text) => withGuildDependency(text, version)),
    shared('.gitignore', (text) => withGitignoreBlock(text, nested)),
    shared('CLAUDE.md', withMethodReference),
    shared('.claude/settings.json', withClaudeSettings),
  ];
}

/** The project owns the link and can declare another place in it, so an existing one is kept. */
function linkChanges(root: string, repository: string, id: string): FileChange[] {
  const path = join(repository, '.guild', 'link.yaml');
  if (existsSync(path)) return [];
  const coordination = relative(repository, root).split(sep).join('/');
  return [{ path, content: stringify({ repo: id, coordination }) }];
}
