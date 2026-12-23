import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parse } from 'yaml';

export interface Project {
  /** Repository that holds the profile. */
  root: string;
  /** Path of the profile. */
  profile: string;
  /** Identifier of the current repository; absent in the repository that holds the profile. */
  repo?: string;
}

/** Finds the project that a folder belongs to, from any of its repositories. */
export function findProject(folder: string): Project {
  const { current, main } = repositoryOf(folder);
  const profile = profileIn(current);
  const link = join(current, '.guild', 'link.yaml');
  if (existsSync(profile)) {
    if (!existsSync(link)) return { root: current, profile };
    throw new Error(
      `${join(current, '.guild')} has profile.yaml and link.yaml, and a project has only one profile. ` +
        'Delete the file that is wrong',
    );
  }
  if (!existsSync(link)) throw new Error(`Guild is not installed in ${current}`);

  const { repo, coordination } = readLink(link);
  // The path of the link starts at the main checkout, because a worktree can be anywhere.
  const root = resolve(main, coordination);
  const coordinated = profileIn(root);
  if (!existsSync(coordinated)) {
    throw new Error(`The coordination repository is missing. Expected its profile at ${coordinated}`);
  }
  return { root, profile: coordinated, repo };
}

function profileIn(repository: string): string {
  return join(repository, '.guild', 'profile.yaml');
}

/** Finds the current checkout of a folder and the main checkout of its repository. */
export function repositoryOf(folder: string): { current: string; main: string } {
  let output: string;
  try {
    output = execFileSync(
      'git',
      ['rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir'],
      { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('Git could not be started', { cause: error });
    }
    throw new Error(`${folder} is not in a Git repository`, { cause: error });
  }
  const [toplevel = '', common = ''] = output.split(/\r?\n/);
  const current = resolve(toplevel);
  // In a submodule the common folder is not beside the files, and there the checkout is the main one.
  return { current, main: basename(common) === '.git' ? resolve(dirname(common)) : current };
}

function readLink(file: string): { repo: string; coordination: string } {
  const link = parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null;
  const { repo, coordination } = link ?? {};
  if (typeof repo !== 'string' || typeof coordination !== 'string') {
    throw new Error(`${file} must have the values "repo" and "coordination"`);
  }
  return { repo, coordination };
}
