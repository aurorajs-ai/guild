// Opens a real Claude Code session, without credentials, and checks that it runs the hook of the project.
// Claude Code runs the hook first and then stops because nobody is logged in, so no model is called.
// It needs `npm run build` and the `claude` command. Usage: node test/real-session.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SESSION_START_HOOK } from '../dist/session-start-hook.js';

const folder = mkdtempSync(join(tmpdir(), 'guild session '));
const project = join(folder, 'project');
const evidence = join(project, 'evidence.json');

mkdirSync(join(project, '.guild'), { recursive: true });
mkdirSync(join(project, '.claude'));
writeFileSync(
  join(project, '.guild', 'bootstrap.mjs'),
  `import { readFileSync, writeFileSync } from 'node:fs';
const { hook_event_name } = JSON.parse(readFileSync(0, 'utf8'));
writeFileSync(${JSON.stringify(evidence)}, JSON.stringify([hook_event_name, ...process.argv.slice(2)]));
`,
);
writeFileSync(
  join(project, '.claude', 'settings.json'),
  JSON.stringify({ hooks: { SessionStart: [{ hooks: [SESSION_START_HOOK] }] } }),
);

// An empty configuration keeps the login and the hooks of the developer out of the check.
const env = { ...process.env, CLAUDE_CONFIG_DIR: join(folder, 'config') };
for (const name of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDECODE', 'CLAUDE_PROJECT_DIR']) {
  delete env[name];
}

// On Windows npm installs `claude` as a .cmd file, which only a shell can start.
const session = spawnSync('claude -p hi', {
  cwd: project,
  env,
  encoding: 'utf8',
  input: '',
  shell: true,
  timeout: 60_000,
});
const actual = existsSync(evidence) ? readFileSync(evidence, 'utf8') : 'nothing';
rmSync(folder, { recursive: true, force: true, maxRetries: 5 });

if (actual === JSON.stringify(['SessionStart', 'session-start'])) {
  console.log(`The hook ran in a real session on ${process.platform}.`);
} else {
  console.error(`The hook did not run. It recorded: ${actual}\n${session.stdout}\n${session.stderr}`);
  process.exitCode = 1;
}
