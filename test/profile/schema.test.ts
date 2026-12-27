import { describe, expect, it } from 'vitest';
import { PROFILE_VALUES } from '../../src/profile/schema.js';

function keys(scope: string, mandatory: boolean): string[] {
  return PROFILE_VALUES.filter((v) => v.scope === scope && v.mandatory === mandatory).map(
    (v) => v.key,
  );
}

describe('profile schema', () => {
  it('holds the mandatory data of the project', () => {
    expect(keys('project', true)).toEqual([
      'project.name',
      'project.purpose',
      'project.users',
      'project.language',
      'project.terms',
      'team',
      'project.lead',
      'host',
      'repos',
      'architecture.summary',
      'architecture.needsApproval',
      'triage.minor',
      'triage.medium',
      'triage.complex',
      'security.surface',
    ]);
  });

  it('holds the mandatory data of each repository', () => {
    expect(keys('repository', true)).toEqual([
      'path',
      'branch',
      'owner',
      'commands.install',
      'commands.build',
      'commands.test',
      'commands.format',
      'worktree.prepare',
      'ports',
      'commands.start',
    ]);
  });

  it('holds the optional data', () => {
    expect(keys('project', false)).toEqual([
      'environments',
      'externalSystems',
      'dates',
      'businessRules',
    ]);
  });

  it('explains every value', () => {
    expect(PROFILE_VALUES.filter((value) => value.meaning.trim() === '')).toEqual([]);
  });
});
