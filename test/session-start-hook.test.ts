import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SESSION_START_HOOK } from '../src/session-start-hook.js';

let project: string;

beforeEach(() => {
  // A path with a space breaks any hook that depends on shell quoting.
  project = mkdtempSync(join(tmpdir(), 'guild project '));
  mkdirSync(join(project, '.guild'));
  copyFileSync(
    fileURLToPath(new URL('./fixtures/bootstrap.mjs', import.meta.url)),
    join(project, '.guild', 'bootstrap.mjs'),
  );
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

it('runs the bootstrap file of the project without a shell', () => {
  // Claude Code replaces the placeholder in each argument and starts the program directly.
  const args = SESSION_START_HOOK.args.map((arg) =>
    arg.replaceAll('${CLAUDE_PROJECT_DIR}', project),
  );

  const result = spawnSync(SESSION_START_HOOK.command, args, {
    cwd: tmpdir(),
    encoding: 'utf8',
    shell: false,
  });

  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toMatchObject({ systemMessage: 'guild probe: session-start' });
});
