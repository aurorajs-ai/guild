import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyChanges } from '../../src/install/changes.js';
import { ownedFileChanges } from '../../src/install/owned-files.js';

let folder: string;
let repository: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'guild files '));
  repository = join(folder, 'shop');
  mkdirSync(repository);
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

/** Creates the templates of one version of Guild. */
function templates(version: string, files: Record<string, string>): string {
  const root = join(folder, `templates-${version}`);
  for (const [name, content] of Object.entries(files)) write(join(root, name), content);
  return root;
}

const install = (version: string, files: Record<string, string>) =>
  applyChanges(repository, ownedFileChanges(repository, templates(version, files), version));
const read = (path: string) => readFileSync(join(repository, path), 'utf8');

describe('files owned by Guild', () => {
  it('writes the files of the version and lists them in the manifest', () => {
    install('1.0.0', { 'guild/method.md': 'one', 'skills/guild-setup/SKILL.md': 'skill' });

    expect(read('.guild/method.md')).toBe('one');
    expect(read('.claude/skills/guild-setup/SKILL.md')).toBe('skill');
    expect(JSON.parse(read('.guild/manifest.json'))).toEqual({
      version: '1.0.0',
      files: ['.claude/skills/guild-setup/SKILL.md', '.guild/method.md'],
    });
  });

  it('replaces the files and removes those that the new version does not ship', () => {
    install('1.0.0', { 'guild/method.md': 'one', 'skills/guild-old/SKILL.md': 'old' });
    write(join(repository, '.claude/skills/own/SKILL.md'), 'project');

    install('2.0.0', { 'guild/method.md': 'two' });

    expect(read('.guild/method.md')).toBe('two');
    expect(existsSync(join(repository, '.claude/skills/guild-old'))).toBe(false);
    expect(read('.claude/skills/own/SKILL.md')).toBe('project');
  });

  it('accepts that a file to remove is already gone', () => {
    install('1.0.0', { 'guild/method.md': 'one', 'guild/old.md': 'old' });
    rmSync(join(repository, '.guild/old.md'));

    expect(() => install('2.0.0', { 'guild/method.md': 'two' })).not.toThrow();
  });

  it.each([
    '../outside.txt',
    '.guild/profile.yaml',
    '.guild/../src/index.ts',
    'package.json',
    '.claude/settings.json',
    '.claude/skills/own/SKILL.md',
  ])(
    'never removes %s, even when the manifest names it',
    (path) => {
      write(join(repository, path), 'project');
      write(
        join(repository, '.guild/manifest.json'),
        JSON.stringify({ version: '1.0.0', files: [path] }),
      );

      install('2.0.0', { 'guild/method.md': 'two' });

      expect(readFileSync(join(repository, path), 'utf8')).toBe('project');
    },
  );
});
