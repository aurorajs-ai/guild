// Entry of the Claude Code hooks of Guild. Guild owns this file: `guild update` replaces it.
// It has no dependencies, because it must explain a clone whose packages are not installed yet.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOCKFILES = {
  'pnpm-lock.yaml': 'pnpm install',
  'yarn.lock': 'yarn install',
  'bun.lock': 'bun install',
  'bun.lockb': 'bun install',
};

if (process.argv[2] === 'session-start') {
  const { message, context } = sessionStart();
  // The developer sees the message, and Claude receives both texts.
  console.log(
    JSON.stringify({
      systemMessage: message,
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: [message, context].filter(Boolean).join('\n\n'),
      },
    }),
  );
}

/** Returns the texts of Guild. A problem is also a message, because the session must stay usable. */
function sessionStart() {
  try {
    const cwd = sessionFolder();
    const repository = repositoryOf(cwd);
    // Only this folder counts: `npx --no guild` does not use the packages of a parent repository.
    const guild = join(repository, 'node_modules', '@aurorajs.dev', 'guild');
    if (!existsSync(join(guild, 'package.json'))) {
      const lockfile = Object.keys(LOCKFILES).find((file) => existsSync(join(repository, file)));
      const command = lockfile ? LOCKFILES[lockfile] : 'npm install';
      return {
        message: `Guild is not installed in this repository and will not work. Install its packages: ${command}`,
      };
    }

    const { bin } = JSON.parse(readFileSync(join(guild, 'package.json'), 'utf8'));
    const result = spawnSync(process.execPath, [join(guild, bin.guild), 'session-start'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr.trim());
    return JSON.parse(result.stdout);
  } catch (error) {
    return { message: `Guild could not check this project: ${error.message}` };
  }
}

/** The variable of the project can name another checkout, so the input of the hook decides. */
function sessionFolder() {
  const { cwd } = JSON.parse(readFileSync(0, 'utf8'));
  return cwd ?? process.cwd();
}

/** Finds the installation that contains a folder; otherwise, the one of this file. */
function repositoryOf(folder) {
  for (let at = resolve(folder); ; at = dirname(at)) {
    if (existsSync(join(at, '.guild', 'bootstrap.mjs'))) return at;
    if (at === dirname(at)) return dirname(dirname(fileURLToPath(import.meta.url)));
  }
}
