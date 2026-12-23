import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { read, repository, temporaryFolder, write } from './install/project.js';

const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
const { dependencies } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { dependencies: Record<string, string> };

let folder: string;
let home: string;
let shop: string;
let back: string;

beforeEach(() => {
  folder = temporaryFolder();
  home = join(folder, 'home');
  mkdirSync(home);
  shop = repository(join(folder, 'shop'));
  write(join(shop, 'openspec/config.yaml'), 'schema: spec-driven\n');
  mkdirSync(join(shop, 'openspec/changes'));
  back = repository(join(shop, 'back'));
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

function openspec(cwd: string, ...args: string[]) {
  // The personal folder is another one, so a file that OpenSpec writes there is visible.
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...{ HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, 'config') },
  };
  // Vitest sets it, and with it OpenSpec does less than on the machine of a developer.
  delete env.NODE_ENV;
  return spawnSync(process.execPath, [bin, 'openspec', ...args], { cwd, env, encoding: 'utf8', input: '' });
}

const changes = (root: string): string[] => {
  const place = join(root, 'openspec/changes');
  return existsSync(place) ? readdirSync(place) : [];
};

describe('guild openspec', () => {
  it('runs the version that Guild fixes', () => {
    const result = openspec(back, '--version');

    expect(result.stdout.trim()).toBe(dependencies['@fission-ai/openspec']);
    expect(result.status).toBe(0);
  });

  it('does not look for a newer version', () => {
    const { stdout } = openspec(back, 'version', '--check', '--json');

    expect(JSON.parse(stdout).update).toMatchObject({ status: 'disabled', latest: null });
  });

  it('ends with the exit code and the error of OpenSpec', () => {
    const result = openspec(back, 'validate', 'nothing-here');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('nothing-here');
    expect(result.stderr).not.toContain('guild:');
  });

  it('passes spaces and quotes as they are', () => {
    const description = 'It\'s "one" change & 100% of $HOME';

    const result = openspec(back, 'new', 'change', 'add-total', '--description', description);

    expect(result.status, result.stderr).toBe(0);
    expect(read(back, 'openspec/changes/add-total/README.md')).toContain(description);
  });

  it('creates the first change in the repository, not in the one that contains it', () => {
    const inside = join(back, 'src');
    mkdirSync(inside);

    expect(openspec(inside, 'new', 'change', 'add-total').status).toBe(0);

    expect(changes(back)).toContain('add-total');
    expect(changes(shop)).toEqual([]);
  });

  it('uses the specifications of a folder inside the repository when it has them', () => {
    const part = join(back, 'packages/api');
    write(join(part, 'openspec/config.yaml'), 'schema: spec-driven\n');

    expect(openspec(part, 'new', 'change', 'add-total').status).toBe(0);

    expect(changes(part)).toContain('add-total');
    expect(existsSync(join(back, 'openspec'))).toBe(false);
  });

  it('creates it there also with an option before the command', () => {
    expect(openspec(back, '--no-color', 'new', 'change', 'add-total').status).toBe(0);

    expect(changes(back)).toContain('add-total');
    expect(changes(shop)).toEqual([]);
  });

  it.each([[['--help']], [['Bad Name']]])('leaves no folder when %j creates no change', (args) => {
    openspec(back, 'new', 'change', ...args);

    expect(existsSync(join(back, 'openspec'))).toBe(false);
  });

  it('creates no folder for another command', () => {
    openspec(back, 'list');

    expect(existsSync(join(back, 'openspec'))).toBe(false);
  });

  // It starts OpenSpec seven times, and each start takes almost a second on Windows.
  it('completes a change from its creation to its archive, without personal files', { timeout: 30_000 }, () => {
    const change = join(back, 'openspec/changes/add-total');
    expect(openspec(back, 'new', 'change', 'add-total').status).toBe(0);
    for (const artifact of ['proposal', 'specs', 'design', 'tasks']) {
      const { stdout } = openspec(back, 'instructions', artifact, '--change', 'add-total', '--json');
      expect(JSON.parse(stdout).template).not.toBe('');
    }
    write(join(change, 'proposal.md'), '# Proposal\n\n## Why\nThe cart has no total and people ask for it every day.\n\n## What Changes\n- Total\n');
    write(join(change, 'design.md'), '# Design\n');
    write(join(change, 'tasks.md'), '# Tasks\n\n- [x] 1.1 Total\n');
    write(
      join(change, 'specs/cart/spec.md'),
      `## Purpose
Shows the cost of a purchase before the person pays for it.

## ADDED Requirements

### Requirement: Total
The cart SHALL show its total.

#### Scenario: Two items
- **WHEN** it has two items
- **THEN** it shows the sum
`,
    );

    expect(openspec(back, 'validate', 'add-total', '--strict').status).toBe(0);
    expect(openspec(back, 'archive', 'add-total', '--yes').status).toBe(0);

    expect(read(back, 'openspec/specs/cart/spec.md')).toContain('### Requirement: Total');
    expect(changes(back)).toEqual(['archive']);
    expect(changes(shop)).toEqual([]);
    expect(readdirSync(home)).toEqual([]);
  });
});
