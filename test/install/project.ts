import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Creates a temporary folder with the path that Git reports for it. */
export function temporaryFolder(): string {
  return realpathSync.native(mkdtempSync(join(tmpdir(), 'guild project ')));
}

export function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export const read = (...path: string[]): string => readFileSync(join(...path), 'utf8');

export function git(folder: string, ...args: string[]): string {
  return execFileSync(
    'git',
    [
      ...['-c', 'user.name=Guild', '-c', 'user.email=guild@example.com'],
      ...['-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args],
    ],
    { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
}

export function repository(path: string): string {
  mkdirSync(path, { recursive: true });
  git(path, 'init', '--quiet');
  return path;
}

export function commitAll(path: string): void {
  git(path, 'add', '--all');
  git(path, 'commit', '--quiet', '--allow-empty', '-m', 'state');
}
