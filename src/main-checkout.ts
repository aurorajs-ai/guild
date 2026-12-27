import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './board/folder.js';
import { refusePrograms } from './board/programs.js';
import { pause } from './lock.js';

/**
 * Moves the main checkout to a commit of the remote, so that every program reads there the current files. It stays as
 * it is when it has another branch or when work of a person would be lost, and then this returns the reason.
 */
export function followRemote(main: string, branch: string, commit: string): string | undefined {
  const current = git(main, 'branch', '--show-current').trim();
  if (current !== branch) {
    return `The main checkout has ${current === '' ? 'no branch' : `the branch ${current}`} and not ${branch}`;
  }
  if (git(main, 'rev-parse', 'HEAD').trim() === commit) return undefined;
  try {
    // A program of the person, such as Backlog.md, would run it there.
    refusePrograms(main, commit);
  } catch (error) {
    return `The main checkout is not current. ${(error as Error).message}`;
  }
  const lock = join(git(main, 'rev-parse', '--absolute-git-dir').trim(), 'index.lock');
  for (let attempt = 1; ; attempt += 1) {
    try {
      // Without these options, Git would put changes of the person aside and replace files that it ignores.
      git(main, 'merge', '--quiet', '--ff-only', '--no-autostash', '--no-overwrite-ignore', commit);
      return undefined;
    } catch (error) {
      // Another process, which can be of Guild, is using it for a moment.
      if (attempt < 20 && existsSync(lock)) {
        pause(50);
        continue;
      }
      return `The main checkout is not current. Git said:\n${(error as Error).message}`;
    }
  }
}
