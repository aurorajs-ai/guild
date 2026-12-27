import { describe, expect, it } from 'vitest';
import { missingValues } from '../../src/profile/missing.js';
import { parseProfile } from '../../src/profile/parse.js';
import { COMPLETE_PROFILE, edited } from './fixture.js';

const missing = (text: string) => missingValues(parseProfile(text));

const withoutFormat = edited(
  "      format: { run: npm run format }\n      start: { run: 'npm",
  "      start: { run: 'npm",
);

describe('missingValues', () => {
  it('finds nothing in a profile with all the mandatory data and no optional data', () => {
    expect(missing(COMPLETE_PROFILE)).toEqual([]);
  });

  it('names the recorded person as responsible', () => {
    const text = `${withoutFormat}pending:\n  - { key: repos.front.commands.format, owner: ana }\n`;

    expect(missing(text)).toEqual([
      {
        key: 'repos.front.commands.format',
        repo: 'front',
        meaning: 'Command that formats the code',
        owner: 'ana',
      },
    ]);
  });

  it('names the owner of the repository when no person is recorded', () => {
    expect(missing(withoutFormat)).toMatchObject([
      { key: 'repos.front.commands.format', owner: 'luis' },
    ]);
  });

  it('names the lead when the repository has no owner', () => {
    expect(missing(edited('    owner: luis\n', '', withoutFormat))).toMatchObject([
      { key: 'repos.front.owner', owner: 'ana' },
      { key: 'repos.front.commands.format', owner: 'ana' },
    ]);
  });

  it('names the lead for a value of the project', () => {
    const [value] = missing(edited('  surface: [ authentication ]', '  surface:'));

    expect(value).toMatchObject({ key: 'security.surface', owner: 'ana' });
    expect(value).not.toHaveProperty('repo');
  });

  it('accepts a command that does not apply and an empty list as answers', () => {
    expect(missing(edited('[ authentication ]', '[]'))).toEqual([]);
  });

  it('reports the data of the worktrees in a profile of an earlier version', () => {
    const earlier = COMPLETE_PROFILE.replace(/ {6}start: .*\n {4}worktree:\n.*\n {4}ports:.*\n( {6}- .*\n)*/g, '');

    expect(missing(earlier)).toMatchObject([
      { key: 'repos.back.worktree.prepare', owner: 'ana' },
      { key: 'repos.back.ports', owner: 'ana' },
      { key: 'repos.back.commands.start', owner: 'ana' },
      { key: 'repos.front.worktree.prepare', owner: 'luis' },
      { key: 'repos.front.ports', owner: 'luis' },
      { key: 'repos.front.commands.start', owner: 'luis' },
    ]);
  });

  it('needs at least one person and one repository', () => {
    const keys = missing('schema: 1\nteam: []\nrepos: []\n').map((value) => value.key);

    expect(keys).toContain('team');
    expect(keys).toContain('repos');
  });
});
