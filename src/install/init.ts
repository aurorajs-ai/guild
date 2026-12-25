import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG, newSettings, settingsIn, supportsBoard } from '../board/settings.js';
import { findProject, repositoryOf } from '../profile/find.js';
import { missingValues, valueAt, type MissingValue } from '../profile/missing.js';
import { parseProfile, type Profile } from '../profile/parse.js';
import { PROFILE_VALUES } from '../profile/schema.js';
import { addPerson, addRepository, setValue } from '../profile/write.js';
import { applyChanges } from './changes.js';
import { installation, pathInside } from './installation.js';
import { askStructure, type Prompter } from './questions.js';
import { readText } from './read-text.js';

export type { Prompter };

export interface InitOptions {
  /** Text of the answers file, which has the format of the profile. */
  answers?: string;
  /** Asks for the absent answers; without it, an absent answer is an error. */
  prompter?: Prompter;
}

export interface InitReport {
  installed: string[];
  notCloned: string[];
  missing: MissingValue[];
  /** Whether it created the board. */
  board: boolean;
}

/** Installs Guild in a project, or completes an installation and keeps its recorded answers. */
export async function init(folder: string, { answers, prompter }: InitOptions): Promise<InitReport> {
  const root = repositoryOf(folder).current;
  const path = join(root, '.guild', 'profile.yaml');
  const recorded = existsSync(path) ? readText(path) : undefined;
  if (recorded === undefined && existsSync(join(root, '.guild', 'link.yaml'))) {
    throw new Error(`This repository belongs to a project. Run "guild init" in ${findProject(root).root}`);
  }

  let text = recorded ?? answers ?? 'schema: 1\n';
  if (recorded !== undefined && answers !== undefined) text = merged(recorded, answers);
  // GitHub is the only host that Guild supports, so there is nothing to ask.
  if (!parseProfile(text).host) text = setValue(text, 'host', 'github');
  if (prompter) text = await askStructure(text, prompter, recorded !== undefined);

  const profile = parseProfile(text);
  checkStructure(profile);
  const { changes, ...report } = installation(root, profile);
  if (text !== recorded) changes.unshift({ path, content: text });
  // The project owns its settings, so they are written only once.
  const board = supportsBoard(profile) && !hasBoard(root);
  if (board) {
    changes.push({ path: join(root, CONFIG), content: newSettings(profile.project?.name ?? '') });
  }
  applyChanges(root, changes);
  return { ...report, missing: missingValues(profile), board };
}

/** Backlog.md also accepts a folder without settings. */
function hasBoard(root: string): boolean {
  return settingsIn(root) !== undefined || ['backlog', '.backlog'].some((name) => existsSync(join(root, name)));
}

/** Adds to the recorded profile the answers that it does not have. */
function merged(recorded: string, answers: string): string {
  const given = parseProfile(answers);
  let text = recorded;

  for (const { key, scope, type } of PROFILE_VALUES) {
    if (scope !== 'project') continue;
    const value = valueAt(given, key);
    if (type === 'people') {
      for (const person of given.team ?? []) {
        const known = parseProfile(text).team?.some(({ id }) => id === person.id);
        if (!known) text = addPerson(text, person);
      }
    } else if (type === 'repositories') {
      for (const repository of given.repos ?? []) {
        const known = parseProfile(text).repos?.find(({ id }) => id === repository.id);
        if (!known) text = addRepository(text, repository);
        else {
          for (const { key: name } of PROFILE_VALUES.filter((entry) => entry.scope === 'repository')) {
            const answer = valueAt(repository, name);
            if (answer != null && valueAt(known, name) == null) {
              text = setValue(text, `repos.${repository.id}.${name}`, answer);
            }
          }
        }
      }
    } else if (value != null && valueAt(parseProfile(text), key) == null) {
      text = setValue(text, key, value);
    }
  }
  return text;
}

/** Checks the answers that the installation cannot do without. */
function checkStructure(profile: Profile): void {
  const structural = /^(project\.name|project\.lead|team|repos|repos\..*\.(path|owner))$/;
  const absent = missingValues(profile).filter(({ key }) => structural.test(key));
  if (absent.length > 0) {
    throw new Error(
      `Missing answers:\n${absent.map(({ key, meaning }) => `  ${key}: ${meaning}`).join('\n')}`,
    );
  }
  const places = new Map<string, string>();
  for (const { id, path } of profile.repos ?? []) {
    const place = pathInside(path ?? '');
    if (!place) throw new Error(`The path of ${id} must be inside the project: ${path}`);
    const other = places.get(place);
    if (other) throw new Error(`${other} and ${id} have the same path: ${path}`);
    places.set(place, id);
  }
}
