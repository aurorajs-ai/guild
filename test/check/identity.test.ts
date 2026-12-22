import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { developerOf, setDeveloper } from '../../src/check/identity.js';
import { init } from '../../src/install/init.js';
import { commitAll, git, repository, temporaryFolder, write } from '../install/project.js';

const ANSWERS = `schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
repos:
  - { id: back, path: ./back, owner: ana }
  - { id: front, path: ./front, owner: luis }
`;
const TEAM = ['ana', 'luis'];

let folder: string;
let shop: string;
let back: string;

beforeEach(async () => {
  folder = temporaryFolder();
  shop = repository(join(folder, 'shop'));
  back = repository(join(shop, 'back'));
  await init(shop, { answers: ANSWERS });
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('developerOf', () => {
  it('finds no identity in a new clone', () => {
    expect(developerOf(shop, TEAM)).toEqual({ known: false });
  });

  it.each(['', 'developer:\n', 'developer: [ana]\n', 'other: ana\n', '{ not yaml'])(
    'finds no identity in the text "%s"',
    (text) => {
      write(join(shop, '.guild/local.yaml'), text);

      expect(developerOf(shop, TEAM)).toEqual({ known: false });
    },
  );

  it('reports a person who is not in the team', () => {
    write(join(shop, '.guild/local.yaml'), 'developer: eva\n');

    expect(developerOf(shop, TEAM)).toEqual({ id: 'eva', known: false });
  });
});

describe('setDeveloper', () => {
  it('records the developer in every clone of the project, outside of Git', () => {
    commitAll(back);
    commitAll(shop);

    setDeveloper(back, 'luis');

    expect(developerOf(shop, TEAM)).toEqual({ id: 'luis', known: true });
    expect(developerOf(back, TEAM)).toEqual({ id: 'luis', known: true });
    expect(existsSync(join(shop, 'front'))).toBe(false);
    expect(git(shop, 'status', '--porcelain')).toBe('');
    expect(git(back, 'status', '--porcelain')).toBe('');
  });

  it('is the same in a worktree of the clone', () => {
    commitAll(back);
    git(back, 'worktree', 'add', '--quiet', join(folder, 'task'));

    setDeveloper(join(folder, 'task'), 'ana');

    expect(developerOf(join(folder, 'task'), TEAM)).toEqual({ id: 'ana', known: true });
    expect(developerOf(back, TEAM)).toEqual({ id: 'ana', known: true });
  });

  it('refuses a person who is not in the team and names the team', () => {
    expect(() => setDeveloper(shop, 'eva')).toThrow('"eva" is not in the team: ana, luis');
    expect(existsSync(join(shop, '.guild/local.yaml'))).toBe(false);
  });
});
