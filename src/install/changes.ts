import { mkdirSync, readdirSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** A file to write, or to remove when it has no content. */
export interface FileChange {
  path: string;
  content?: string;
}

/**
 * Writes the changes. They are calculated completely before, so a file that Guild cannot understand
 * stops the command while nothing has been written.
 */
export function applyChanges(changes: readonly FileChange[]): void {
  for (const { path, content } of changes) {
    if (content === undefined) {
      rmSync(path, { force: true });
      removeEmptyFolder(dirname(path));
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  }
}

function removeEmptyFolder(folder: string): void {
  try {
    if (readdirSync(folder).length === 0) rmdirSync(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
