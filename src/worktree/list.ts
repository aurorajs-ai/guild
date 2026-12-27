import { resolve } from 'node:path';
import { runProgram } from '../github.js';

export interface Worktree {
  path: string;
  branch?: string;
  locked: boolean;
}

/** Lists the checkouts that Git knows, also those whose folder is no longer there. */
export function worktreesOf(main: string): Worktree[] {
  return runProgram('git', ['worktree', 'list', '--porcelain'], main)
    .trim()
    .split(/\r?\n\r?\n/)
    .map((block) => {
      const value = (key: string): string | undefined =>
        lines(block)
          .find((line) => line === key || line.startsWith(`${key} `))
          ?.slice(key.length + 1);
      const branch = value('branch')?.slice('refs/heads/'.length);
      return {
        path: resolve(value('worktree') ?? ''),
        locked: value('locked') !== undefined,
        ...(branch && { branch }),
      };
    });
}

const lines = (text: string): string[] => text.split(/\r?\n/).filter((line) => line !== '');
