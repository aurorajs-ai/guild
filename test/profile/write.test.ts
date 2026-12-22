import { describe, expect, it } from 'vitest';
import { ProfileError } from '../../src/profile/parse.js';
import { setPending, setValue } from '../../src/profile/write.js';
import { COMPLETE_PROFILE, edited } from './fixture.js';

describe('setValue', () => {
  it('changes only its value in the whole file', () => {
    expect(setValue(COMPLETE_PROFILE, 'project.lead', 'luis')).toBe(
      edited('lead: ana # decides', 'lead: luis # decides'),
    );
  });

  it('changes a command of one repository', () => {
    const verified = { run: 'npm test', verified: '2027-02-01' };

    expect(setValue(COMPLETE_PROFILE, 'repos.back.commands.test', verified)).toBe(
      edited('test: { run: npm test }', 'test:\n        run: npm test\n        verified: 2027-02-01'),
    );
  });

  it('does not fold a long text', () => {
    const purpose = 'Sell spare parts '.repeat(12).trim();

    expect(setValue(COMPLETE_PROFILE, 'project.purpose', purpose)).toBe(
      edited('Sell spare parts', purpose),
    );
  });

  it('creates the group of a value that has none', () => {
    expect(setValue('schema: 1\n# Later\n', 'triage.minor', 'Change a label')).toContain(
      'triage:\n  minor: Change a label\n',
    );
    expect(setValue('schema: 1\ntriage:\nhost: github\n', 'triage.minor', 'Change a label')).toBe(
      'schema: 1\ntriage:\n  minor: Change a label\nhost: github\n',
    );
  });

  it('removes the pending entry of the value and keeps the others', () => {
    const text = edited('  minor: Change a label\n', '');
    const pending = (...entries: string[]) => `${text}pending:\n${entries.join('')}`;
    const minor = '  - { key: triage.minor, owner: ana }\n';
    const dates = '  # Ask in March.\n  - { key: dates, owner: luis }\n';

    const result = setValue(pending(minor, dates), 'triage.minor', 'Change a label');

    expect(result).toBe(
      `${edited(
        '  minor: Change a label\n  medium: Add a filter\n  complex: Change the payment flow\n',
        '  medium: Add a filter\n  complex: Change the payment flow\n  minor: Change a label\n',
      )}pending:\n${dates}`,
    );
  });

  it('refuses an invalid value and an unknown key', () => {
    expect(() => setValue(COMPLETE_PROFILE, 'project.lead', 'eva')).toThrow(ProfileError);
    expect(() => setValue(COMPLETE_PROFILE, 'project.token', 'abc')).toThrow(ProfileError);
    expect(() => setValue(COMPLETE_PROFILE, 'repos.other.branch', 'main')).toThrow(/repos\.other/);
  });

  it('keeps Windows line endings', () => {
    const windows = (text: string) => text.replaceAll('\n', '\r\n');

    expect(setValue(windows(COMPLETE_PROFILE), 'project.lead', 'luis')).toBe(
      windows(edited('lead: ana # decides', 'lead: luis # decides')),
    );
  });
});

describe('setPending', () => {
  const text = edited('  minor: Change a label\n', '');

  it('records the person who must answer', () => {
    expect(setPending(text, 'triage.minor', 'luis')).toBe(
      `${text}pending:\n  - key: triage.minor\n    owner: luis\n`,
    );
  });

  it('changes the person of a value that is already pending', () => {
    const first = setPending(text, 'triage.minor', 'luis');

    expect(setPending(first, 'triage.minor', 'ana')).toBe(
      `${text}pending:\n  - key: triage.minor\n    owner: ana\n`,
    );
  });

  it('starts the list again after it became empty', () => {
    expect(setPending(`${text}pending: []\n`, 'triage.minor', 'luis')).toBe(
      setPending(text, 'triage.minor', 'luis'),
    );
  });

  it('refuses a person outside the team and an unknown value', () => {
    expect(() => setPending(text, 'triage.minor', 'eva')).toThrow(ProfileError);
    expect(() => setPending(text, 'triage.other', 'ana')).toThrow(ProfileError);
  });

  it('refuses to mark an answered value as pending', () => {
    expect(() => setPending(COMPLETE_PROFILE, 'triage.minor', 'ana')).toThrow(/already has an answer/);
  });
});
