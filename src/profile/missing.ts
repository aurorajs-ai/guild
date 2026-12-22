import type { Profile } from './parse.js';
import { PROFILE_VALUES, type ValueDefinition } from './schema.js';

export interface MissingValue {
  /** Full key, such as `project.purpose` or `repos.back.commands.test`. */
  key: string;
  /** Identifier of the repository that the value belongs to; absent for a value of the project. */
  repo?: string;
  meaning: string;
  /** Person who must answer; absent only while the project has no lead. */
  owner?: string;
}

/** Lists the mandatory values without an answer, in the order of the schema. */
export function missingValues(profile: Profile): MissingValue[] {
  const lead = profile.project?.lead ?? undefined;
  const recorded = new Map((profile.pending ?? []).map(({ key, owner }) => [key, owner]));

  const describe = (
    { meaning }: ValueDefinition,
    key: string,
    fallback: string | undefined,
    repo?: string,
  ): MissingValue => {
    const owner = recorded.get(key) ?? fallback;
    return { key, ...(repo && { repo }), meaning, ...(owner && { owner }) };
  };

  return [
    ...unanswered('project', profile).map((value) => describe(value, value.key, lead)),
    ...(profile.repos ?? []).flatMap((repo) =>
      unanswered('repository', repo).map((value) =>
        describe(value, `repos.${repo.id}.${value.key}`, repo.owner ?? lead, repo.id),
      ),
    ),
  ];
}

/** Reads a value of the profile, or of one repository, from its key in the schema. */
export function valueAt(source: object, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>((at, name) => (at as Record<string, unknown> | null)?.[name], source);
}

function unanswered(scope: ValueDefinition['scope'], source: object): ValueDefinition[] {
  return PROFILE_VALUES.filter((value) => {
    if (value.scope !== scope || !value.mandatory) return false;
    const answer = valueAt(source, value.key);
    // An empty list says "there are none", but a project always has a team and a repository.
    const needsOne = value.type === 'people' || value.type === 'repositories';
    return answer == null || (needsOne && (answer as unknown[]).length === 0);
  });
}
