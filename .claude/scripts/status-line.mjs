// Status line of Claude Code, ported from Catalyst to Node so that it also works on native Windows.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
const folder = input.workspace.current_dir;

/** Returns the output of Git, or empty text outside a repository. */
function git(...args) {
  return spawnSync('git', ['-C', folder, ...args], { encoding: 'utf8' }).stdout ?? '';
}

const segments = [`[${input.model.display_name}] 📁 ${basename(folder)}`];

const branch = git('branch', '--show-current').trim();
if (branch) {
  // A plain `status` takes index.lock. This runs on every refresh, so it would make other Git
  // commands fail.
  const changes = git('--no-optional-locks', 'status', '--porcelain').split('\n').length - 1;
  segments.push(`🌿 ${branch}${changes > 0 ? ` ✚${changes}` : ''}`);
}

segments.push(`🧠 ${Math.floor(input.context_window?.used_percentage ?? 0)}%`);
console.log(segments.join(' | '));
