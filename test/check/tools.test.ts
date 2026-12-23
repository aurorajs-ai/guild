import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { guildProblems, npmToolProblems } from '../../src/check/tools.js';
import { temporaryFolder, write } from '../install/project.js';

let folder: string;

beforeEach(() => {
  folder = temporaryFolder();
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

const json = (value: unknown) => JSON.stringify(value);

describe('Backlog.md and OpenSpec', () => {
  /** Creates the package of Guild with the given versions of its tools beside it. */
  function guildWith(tools: Record<string, string>): string {
    const guild = join(folder, 'node_modules', '@aurorajs.dev', 'guild');
    write(
      join(guild, 'package.json'),
      json({ dependencies: { 'backlog.md': '2.0.5', '@fission-ai/openspec': '2.4.2', yaml: '1.0.0' } }),
    );
    for (const [name, version] of Object.entries(tools)) {
      write(join(folder, 'node_modules', name, 'package.json'), json({ version }));
    }
    return guild;
  }

  it('accepts the fixed versions', () => {
    const guild = guildWith({ 'backlog.md': '2.0.5', '@fission-ai/openspec': '2.4.2' });

    expect(npmToolProblems(guild, 'npm install')).toEqual([]);
  });

  it('reports an absent tool with the command that installs it', () => {
    const guild = guildWith({ '@fission-ai/openspec': '2.4.2' });

    expect(npmToolProblems(guild, 'pnpm install')).toEqual([
      {
        tool: 'Backlog.md',
        status: 'missing',
        message: 'Backlog.md 2.0.5 is not installed',
        command: 'pnpm install',
      },
    ]);
  });

  it.each(['2.4.1', '2.5.0'])('reports OpenSpec %s, because the version is fixed', (version) => {
    const guild = guildWith({ 'backlog.md': '2.0.5', '@fission-ai/openspec': version });

    expect(npmToolProblems(guild, 'npm install')).toMatchObject([
      { tool: 'OpenSpec', status: 'different', message: `OpenSpec is ${version} and Guild needs 2.4.2` },
    ]);
  });
});

describe('Guild', () => {
  const GUILD = '@aurorajs.dev/guild';

  /** Creates a repository that declares a version of Guild and has the files of another. */
  function repository(name: string, declared: string, files = declared): string {
    const path = join(folder, name);
    write(join(path, 'package.json'), json({ devDependencies: { [GUILD]: declared } }));
    write(join(path, '.guild', 'manifest.json'), json({ version: files, files: [] }));
    return path;
  }

  it('accepts the same version everywhere', () => {
    const root = repository('shop', '1.2.0');
    const back = repository('shop/back', '1.2.0');

    expect(
      guildProblems({ installed: '1.2.0', current: back, root, clones: [{ id: 'back', path: back }] }),
    ).toEqual([]);
  });

  it('reports packages that are older than the version of the repository', () => {
    const root = repository('shop', '1.2.0');
    write(join(root, 'pnpm-lock.yaml'), '');

    expect(guildProblems({ installed: '1.1.0', current: root, root, clones: [] })).toEqual([
      {
        tool: 'Guild',
        status: 'different',
        message: 'Guild 1.1.0 is installed and this repository needs 1.2.0',
        command: 'pnpm install',
      },
    ]);
  });

  it('proposes an update when the repository declares a range, which no installation can match', () => {
    const root = repository('shop', '^1.2.0');

    expect(guildProblems({ installed: '1.2.0', current: root, root, clones: [] })).toMatchObject([
      { status: 'different', command: 'npx --no guild update' },
    ]);
  });

  it('reports the versions of two repositories and the command that aligns them', () => {
    const root = repository('shop', '1.2.0');
    const back = repository('shop/back', '1.1.0');

    expect(
      guildProblems({ installed: '1.2.0', current: root, root, clones: [{ id: 'back', path: back }] }),
    ).toEqual([
      {
        tool: 'Guild',
        status: 'different',
        repo: 'back',
        message: 'back has Guild 1.1.0 and the repository of the profile has 1.2.0',
        command: `npx --no guild update (in ${root})`,
      },
    ]);
  });

  it('compares the installed files when Guild comes from a packed file', () => {
    const root = repository('shop', 'file:guild.tgz', '1.1.0');

    expect(guildProblems({ installed: '1.1.0', current: root, root, clones: [] })).toEqual([]);
    expect(guildProblems({ installed: '1.2.0', current: root, root, clones: [] })).toMatchObject([
      { status: 'different', command: 'npx --no guild update' },
    ]);
  });
});
