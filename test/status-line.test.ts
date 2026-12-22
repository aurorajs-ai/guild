import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../templates/guild/status-line.mjs', import.meta.url));

let folder: string;

beforeEach(() => {
  folder = join(mkdtempSync(join(tmpdir(), 'guild status ')), 'shop');
  mkdirSync(folder);
});

afterEach(() => rmSync(join(folder, '..'), { recursive: true, force: true }));

function statusLine(percentage: number | null = 42.7): string {
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    input: JSON.stringify({
      model: { display_name: 'Opus' },
      workspace: { current_dir: folder },
      context_window: { used_percentage: percentage },
    }),
  });
  expect(result.stderr).toBe('');
  return result.stdout;
}

describe('status line', () => {
  it('shows the model, the folder and the used context outside a repository', () => {
    expect(statusLine()).toBe('[Opus] 📁 shop | 🧠 42%\n');
  });

  it('shows zero before the first answer of the model', () => {
    expect(statusLine(null)).toBe('[Opus] 📁 shop | 🧠 0%\n');
  });

  it('shows the branch of a repository without changes', () => {
    execFileSync('git', ['init', '--quiet', '--initial-branch=topic'], { cwd: folder });

    expect(statusLine()).toBe('[Opus] 📁 shop | 🌿 topic | 🧠 42%\n');
  });

  it('shows the number of changed files', () => {
    execFileSync('git', ['init', '--quiet', '--initial-branch=topic'], { cwd: folder });
    writeFileSync(join(folder, 'one.txt'), '');
    writeFileSync(join(folder, 'two.txt'), '');

    expect(statusLine()).toBe('[Opus] 📁 shop | 🌿 topic ✚2 | 🧠 42%\n');
  });
});
