import { describe, expect, it } from 'vitest';
import { parseProfile, ProfileError, type ProfileIssue } from '../../src/profile/parse.js';
import { COMPLETE_PROFILE, edited } from './fixture.js';

function issues(text: string): ProfileIssue[] {
  try {
    parseProfile(text);
  } catch (error) {
    if (error instanceof ProfileError) return error.issues;
    throw error;
  }
  return [];
}

describe('parseProfile', () => {
  it('reads a complete profile', () => {
    const profile = parseProfile(COMPLETE_PROFILE);

    expect(profile.project?.lead).toBe('ana');
    expect(profile.repos?.[0]?.commands?.install).toEqual({ run: 'npm ci', verified: '2027-01-08' });
  });

  it('accepts a profile with mandatory values without an answer', () => {
    expect(parseProfile('schema: 1\nproject:\n  name: shop\n  purpose:\n').project?.name).toBe('shop');
  });

  it('accepts the optional data', () => {
    const optional = `environments: [ staging ]
externalSystems: [ payment gateway ]
dates:
  - { date: 2027-03-01, meaning: Launch }
businessRules: [ An order has at least one line ]
`;
    expect(issues(COMPLETE_PROFILE + optional)).toEqual([]);
  });

  it('refuses an unknown key and names its position', () => {
    expect(issues(edited('  language: es', '  token: abc\n  language: es'))).toEqual([
      { key: 'project.token', line: 4, column: 3, message: 'unknown key' },
    ]);
  });

  it('never repeats the content of an unknown key', () => {
    expect(() => parseProfile(edited('  language: es', '  token: abc\n  language: es'))).toThrow(
      /^(?![\s\S]*abc)/,
    );
  });

  it('refuses a duplicated repository identifier', () => {
    expect(issues(edited('id: front', 'id: back'))).toEqual([
      { key: 'repos[1].id', line: 29, column: 9, message: 'duplicated identifier "back"' },
    ]);
  });

  it('refuses a duplicated team identifier', () => {
    const text = edited('host:', '  - { id: luis, name: Luisa, github: luisa }\nhost:');
    expect(issues(text)).toMatchObject([{ key: 'team[2].id', line: 13 }]);
  });

  it('refuses a pending value of a person who is not in the team', () => {
    const text = `${COMPLETE_PROFILE}pending:\n  - { key: repos.back.commands.test, owner: eva }\n`;
    expect(issues(text)).toEqual([
      {
        key: 'repos.back.commands.test',
        line: 54,
        column: 45,
        message: '"eva" is not in the team',
      },
    ]);
  });

  it.each([
    ['project lead', 'lead: ana', 'lead: eva', 'project.lead'],
    ['repository owner', 'owner: luis', 'owner: eva', 'repos[1].owner'],
  ])('refuses a %s who is not in the team', (_, from, to, key) => {
    expect(issues(edited(from, to))).toMatchObject([{ key, message: '"eva" is not in the team' }]);
  });

  it.each(['repos.other.path', 'repos.back.commands.deploy', 'project.color'])(
    'refuses the pending key %s',
    (key) => {
      const text = `${COMPLETE_PROFILE}pending:\n  - { key: ${key}, owner: ana }\n`;
      expect(issues(text)).toMatchObject([
        { key: 'pending[0].key', line: 54, message: `"${key}" is not a value of the profile` },
      ]);
    },
  );

  it.each([
    ['a number instead of text', 'name: shop', 'name: 12', 'project.name'],
    ['empty text', 'name: shop', 'name: ""', 'project.name'],
    ['another host', 'host: github', 'host: gitlab', 'host'],
    ['another schema', 'schema: 1', 'schema: 2', 'schema'],
    ['text instead of a list', '[ authentication ]', 'authentication', 'security.surface'],
    ['a list instead of a group', 'triage:\n  minor: Change a label\n  medium: Add a filter\n  complex: Change the payment flow', 'triage: []', 'triage'],
    ['an identifier with a dot', 'id: front', 'id: web.front', 'repos[1].id'],
    ['a person without a name', 'name: Luis, ', '', 'team[1].name'],
    ['a date that does not exist', '2027-01-08', '2027-02-30', 'repos[0].commands.install.verified'],
    ['a command without an answer', '{ notApplicable: Interpreted service }', '{}', 'repos[0].commands.build'],
    [
      'a command with two answers',
      'notApplicable: Interpreted service',
      'notApplicable: None, run: make',
      'repos[0].commands.build',
    ],
  ])('refuses %s', (_, from, to, key) => {
    expect(issues(edited(from, to))).toMatchObject([{ key }]);
  });

  it.each([
    ['name', 'name: API_PORT', 'name: WEB_PORT', 'WEB_PORT'],
    ['port', 'port: 4300', 'port: 4200', '4200'],
  ])('refuses two ports with the same %s', (field, from, to, value) => {
    expect(issues(edited(from, to))).toMatchObject([
      { key: `repos[1].ports[1].${field}`, line: 43, message: `"${value}" is repeated` },
    ]);
  });

  it.each([
    ['API_PORT', 'api port', 'name'],
    ['API_PORT', 'api_port', 'name'],
    ['4300', '0', 'port'],
    ['4300', '65536', 'port'],
    ['4300', '43.5', 'port'],
    ['4300', '"4300"', 'port'],
    [', port: 4300', '', 'port'],
  ])('refuses the port with %s changed to %s', (from, to, field) => {
    expect(issues(edited(from, to))).toMatchObject([
      { key: `repos[1].ports[1].${field}`, line: 43 },
    ]);
  });

  it('refuses a start command with a port that nobody declared', () => {
    expect(issues(edited('--port {WEB_PORT}', '--port {WEB_PORT} --api {OLD_PORT}'))).toEqual([
      {
        key: 'repos[1].commands.start.run',
        line: 38,
        column: 21,
        message: '"OLD_PORT" is not in the list of ports',
      },
    ]);
    expect(issues(edited('--port {WEB_PORT}', '--port {port}'))).toMatchObject([
      { message: '"port" is not in the list of ports' },
    ]);
  });

  it('leaves to the shell what is not a place for a port', () => {
    expect(issues(edited('--port {WEB_PORT}', '--port ${OTHER} --only {a,b} {{.Name}}'))).toEqual([]);
  });

  it('accepts the start command while nobody has answered the ports', () => {
    const text = COMPLETE_PROFILE.replace(/ {4}ports:\n( {6}- .*\n)+/, '');
    expect(text).not.toContain('WEB_PORT,');
    expect(issues(text)).toEqual([]);
  });

  it('refuses a profile without a schema version', () => {
    expect(issues('host: github\n')).toMatchObject([{ key: 'schema' }]);
    expect(issues('')).toMatchObject([{ key: 'schema' }]);
  });

  it('refuses text that is not YAML and names its position', () => {
    expect(issues('schema: 1\nhost: [\n')).toMatchObject([{ line: 3 }]);
  });

  it('reports every error in one message with its position', () => {
    const text = edited('host: github', 'host: gitlab', edited('lead: ana', 'lead: eva'));
    expect(() => parseProfile(text)).toThrow(/5:9 project\.lead: .*\n.*13:7 host: /);
  });

  it('names the same position in a file with Windows line endings', () => {
    const text = edited('lead: ana', 'lead: eva').replaceAll('\n', '\r\n');
    expect(issues(text)).toMatchObject([{ key: 'project.lead', line: 5, column: 9 }]);
  });
});
