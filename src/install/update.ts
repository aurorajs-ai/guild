import { readFileSync } from 'node:fs';
import { findProject } from '../profile/find.js';
import { parseProfile } from '../profile/parse.js';
import { applyChanges } from './changes.js';
import { installation, type Installation } from './installation.js';

/** Replaces the files of Guild in every cloned repository of the project that the folder belongs to. */
export function update(folder: string): Omit<Installation, 'changes'> {
  const { root, profile } = findProject(folder);
  const { changes, ...report } = installation(root, parseProfile(readFileSync(profile, 'utf8')));
  applyChanges(root, changes);
  return report;
}
