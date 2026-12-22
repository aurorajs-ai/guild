import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { read, repository, temporaryFolder, write } from './project.js';

const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url));

let folder: string;
let shop: string;

beforeEach(() => {
  folder = temporaryFolder();
  shop = repository(join(folder, 'shop'));
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

function guild(...args: string[]) {
  return spawnSync(process.execPath, [bin, ...args], { cwd: shop, encoding: 'utf8', input: '' });
}

const ANSWERS = `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
repos:
  - { id: back, path: ./back, owner: ana }
  - { id: front, path: ./front, owner: ana }
`;

describe('guild init', () => {
  it('installs from an answers file and names what is left to do', () => {
    repository(join(shop, 'back'));
    write(join(folder, 'answers.yaml'), ANSWERS);

    const result = guild('init', '--answers', '../answers.yaml');

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('front is not cloned');
    expect(result.stdout).toContain('repos.back.commands.test (@ana)');
    expect(result.stdout).toContain('/guild-setup');
    expect(existsSync(join(shop, 'back/.guild/link.yaml'))).toBe(true);
  });

  it('fails without a terminal, names the missing answer and writes no file', () => {
    write(join(folder, 'answers.yaml'), ANSWERS.replace(', lead: ana', ''));

    const result = guild('init', '--answers', '../answers.yaml');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('project.lead');
    expect(result.stderr).not.toContain('    at ');
    expect(readdirSync(shop)).toEqual(['.git']);
  });

  it('names the answers file that does not exist', () => {
    const result = guild('init', '--answers', 'other.yaml');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('other.yaml');
  });
});

describe('guild update', () => {
  it('replaces the files of Guild', () => {
    write(join(folder, 'answers.yaml'), ANSWERS);
    guild('init', '--answers', '../answers.yaml');
    write(join(shop, '.guild/method.md'), 'old');

    const result = guild('update');

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(read(shop, '.guild/method.md')).not.toBe('old');
  });

  it('fails in a repository without Guild', () => {
    const result = guild('update');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Guild is not installed');
  });
});

it('guild refuses an unknown option', () => {
  const result = guild('update', '--force');

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('--force');
});

describe('installed status line', () => {
  it('runs with the command of the settings', () => {
    write(join(folder, 'answers.yaml'), ANSWERS);
    guild('init', '--answers', '../answers.yaml');
    const { command } = JSON.parse(read(shop, '.claude/settings.json')).statusLine;

    const result = spawnSync(command, {
      cwd: shop,
      shell: true,
      encoding: 'utf8',
      input: JSON.stringify({ model: { display_name: 'Opus' }, workspace: { current_dir: shop } }),
    });

    expect(result.stderr).toBe('');
    expect(result.stdout).toMatch(/^\[Opus\] 📁 shop \| .*🧠 0%\n$/u);
  });
});
