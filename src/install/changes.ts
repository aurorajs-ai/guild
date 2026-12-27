import {
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, relative, sep } from 'node:path';

/** A file to write, or to remove when it has no content. */
export interface FileChange {
  path: string;
  content?: string;
}

/**
 * Writes the changes. They are calculated completely before, so a file that Guild cannot understand
 * stops the command while nothing has been written. The same happens with a path that a link takes out of
 * the project, because a cloned repository can contain links that its developer did not create.
 */
export function applyChanges(root: string, changes: readonly FileChange[]): void {
  const realRoot = realpathSync.native(root);
  for (const { path, content } of changes) {
    // Removing a link does not follow it, so there only its folder matters.
    if (!staysInside(realRoot, content === undefined ? dirname(path) : path)) {
      throw new Error(`${path} is a link, or is behind one, that leads outside of the project`);
    }
  }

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

/** Follows the links of the part of the path that exists. */
export function staysInside(realRoot: string, path: string): boolean {
  if (lstatSync(path, { throwIfNoEntry: false }) === undefined) {
    return staysInside(realRoot, dirname(path));
  }
  let real: string;
  try {
    real = realpathSync.native(path);
  } catch {
    // The target of the link does not exist, so nobody can say where the file would be created.
    return false;
  }
  const place = relative(realRoot, real);
  return place !== '..' && !place.startsWith(`..${sep}`) && !isAbsolute(place);
}

function removeEmptyFolder(folder: string): void {
  try {
    if (readdirSync(folder).length === 0) rmdirSync(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
