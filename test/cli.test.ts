import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };

describe('guild command', () => {
  it('prints the version of the package', () => {
    const output = execFileSync(process.execPath, [bin, '--version'], { encoding: 'utf8' });

    expect(output).toBe(`${version}\n`);
  });

  it('prints its usage when it runs without arguments', () => {
    const output = execFileSync(process.execPath, [bin], { encoding: 'utf8' });

    expect(output).toContain('Usage: guild');
  });

  it('fails and names an unknown command', () => {
    const result = spawnSync(process.execPath, [bin, 'unknown-command'], { encoding: 'utf8' });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('unknown-command');
  });
});
