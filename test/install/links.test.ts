import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { init } from '../../src/install/init.js';
import { update } from '../../src/install/update.js';
import { read, repository, temporaryFolder, write } from './project.js';

const ANSWERS = `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
repos:
  - { id: back, path: back, owner: ana }
`;

let folder: string;
let shop: string;
let outside: string;

beforeEach(() => {
  folder = temporaryFolder();
  shop = repository(join(folder, 'shop'));
  outside = join(folder, 'outside');
  mkdirSync(outside);
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

// A junction needs no special permission on Windows; other systems ignore the type.
const linkFolder = (target: string, path: string) => symlinkSync(target, path, 'junction');

describe('links that leave the project', () => {
  it.each(['.guild', '.claude'])('stop the installation before it writes: %s', async (name) => {
    linkFolder(outside, join(shop, name));

    await expect(init(shop, { answers: ANSWERS })).rejects.toThrow('outside of the project');

    expect(readdirSync(outside)).toEqual([]);
    expect(existsSync(join(shop, 'package.json'))).toBe(false);
  });

  it('stop an update that would remove a file', async () => {
    const back = repository(join(shop, 'back'));
    await init(shop, { answers: ANSWERS });
    rmSync(join(back, '.guild'), { recursive: true });
    write(join(outside, 'mine.txt'), 'mine');
    write(
      join(outside, 'manifest.json'),
      JSON.stringify({ version: '1.0.0', files: ['.guild/mine.txt'] }),
    );
    linkFolder(outside, join(back, '.guild'));

    expect(() => update(shop)).toThrow('outside of the project');

    expect(read(outside, 'mine.txt')).toBe('mine');
  });

  // Windows allows links to files only with a special permission.
  it.skipIf(process.platform === 'win32')('are removed without touching their target', async () => {
    await init(shop, { answers: ANSWERS });
    write(join(outside, 'mine.txt'), 'mine');
    symlinkSync(join(outside, 'mine.txt'), join(shop, '.guild/old.txt'));
    write(
      join(shop, '.guild/manifest.json'),
      JSON.stringify({ version: '1.0.0', files: ['.guild/old.txt'] }),
    );

    update(shop);

    expect(readdirSync(join(shop, '.guild'))).not.toContain('old.txt');
    expect(read(outside, 'mine.txt')).toBe('mine');
  });

  it('stop the installation in a code repository', async () => {
    repository(join(outside, 'back'));
    linkFolder(join(outside, 'back'), join(shop, 'back'));

    await expect(init(shop, { answers: ANSWERS })).rejects.toThrow('outside of the project');

    expect(readdirSync(join(outside, 'back'))).toEqual(['.git']);
  });

  // Windows allows links to files only with a special permission.
  it.skipIf(process.platform === 'win32')('stop it also when their target does not exist', async () => {
    symlinkSync(join(outside, 'new.md'), join(shop, 'CLAUDE.md'));

    await expect(init(shop, { answers: ANSWERS })).rejects.toThrow('outside of the project');

    expect(readdirSync(outside)).toEqual([]);
  });
});

it.skipIf(process.platform === 'win32')('follows a link that stays in the project', async () => {
  write(join(shop, 'AGENTS.md'), '# Shop\n');
  symlinkSync('AGENTS.md', join(shop, 'CLAUDE.md'));

  await init(shop, { answers: ANSWERS });

  expect(lstatSync(join(shop, 'CLAUDE.md')).isSymbolicLink()).toBe(true);
  expect(read(shop, 'AGENTS.md')).toBe('# Shop\n\n@.guild/method.md\n');
});

it('refuses a path that would add lines to .gitignore', async () => {
  const answers = ANSWERS.replace('path: back', 'path: "back\\n!secret"');

  await expect(init(shop, { answers })).rejects.toThrow('must be inside the project');
});
