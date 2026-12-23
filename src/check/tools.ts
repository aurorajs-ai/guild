import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { clonesOf, nestedRepositories } from '../install/installation.js';
import { hasGuildFiles } from '../install/owned-files.js';
import { GUILD_PACKAGE } from '../package.js';
import type { Profile } from '../profile/parse.js';

/** A tool that Guild needs and that is not as it should be. */
export interface ToolProblem {
  tool: 'Guild' | 'Backlog.md' | 'OpenSpec' | 'Claude Code' | 'Superpowers';
  /** `unknown` means that nobody could check it, not that it is missing. */
  status: 'missing' | 'disabled' | 'old' | 'different' | 'unknown';
  message: string;
  /** Command that solves it. */
  command?: string;
  /** Repository with the problem; absent when it affects the whole project. */
  repo?: string;
}

const NPM_TOOLS = { 'Backlog.md': 'backlog.md', OpenSpec: '@fission-ai/openspec' } as const;

interface PackageFile {
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/** Checks the tools that npm installs with Guild. Their fixed versions are in its `package.json`. */
export function npmToolProblems(guild: string, install: string): ToolProblem[] {
  const needed = readJson<PackageFile>(join(guild, 'package.json'))?.dependencies ?? {};
  // Node looks in these folders, whatever program installed the packages.
  const folders = createRequire(join(guild, 'package.json')).resolve.paths('any') ?? [];

  return Object.entries(NPM_TOOLS).flatMap(([tool, name]): ToolProblem[] => {
    const version = needed[name];
    const file = folders.map((folder) => join(folder, name, 'package.json')).find(existsSync);
    const found = file && readJson<PackageFile>(file)?.version;
    if (found === version) return [];
    return [
      {
        tool: tool as keyof typeof NPM_TOOLS,
        status: found ? 'different' : 'missing',
        message: found
          ? `${tool} is ${found} and Guild needs ${version}`
          : `${tool} ${version} is not installed`,
        command: install,
      },
    ];
  });
}

const EXACT = /^\d+\.\d+\.\d+(-[\w.-]+)?$/;

export interface GuildVersions {
  /** Version of the package that is running. */
  installed: string;
  /** Checkout where the command runs. */
  current: string;
  /** Repository that holds the profile. */
  root: string;
  clones: readonly { id: string; path: string }[];
}

/** Finds the code repositories where nobody can work with Guild from this machine. */
export function repositoryProblems(main: string, profile: Profile): ToolProblem[] {
  const clones = clonesOf(main, profile).map(({ id }) => id);
  return nestedRepositories(profile).flatMap(({ id, path }): ToolProblem[] => {
    // A repository without a valid path has a missing value or an error of the profile.
    if (!path) return [];
    const problem = { tool: 'Guild', status: 'missing', repo: id } as const;
    const place = join(main, path);
    if (!clones.includes(id)) {
      const message = `${id} is not on this machine. Clone it at ${place}`;
      return [{ ...problem, message }];
    }
    if (hasGuildFiles(place) && existsSync(join(place, '.guild', 'link.yaml'))) return [];
    const message = `Guild is not installed in ${id}`;
    return [{ ...problem, message, command: `npx --no guild init (in ${main})` }];
  });
}

/** Compares the version of Guild that runs with the one of each repository. */
export function guildProblems({ installed, current, root, clones }: GuildVersions): ToolProblem[] {
  const problems: ToolProblem[] = [];
  const different = { tool: 'Guild', status: 'different' } as const;

  const here = versionIn(current);
  if (here && here.version !== installed) {
    problems.push({
      ...different,
      message: `Guild ${installed} is installed and this repository needs ${here.version}`,
      // No installation makes a range equal to a version, and an update writes the exact one.
      command: here.declared && EXACT.test(here.version) ? installCommand(current) : 'npx --no guild update',
    });
  }

  const reference = versionIn(root)?.version;
  for (const { id, path } of clones) {
    const version = versionIn(path)?.version;
    if (!version || !reference || version === reference) continue;
    problems.push({
      ...different,
      repo: id,
      message: `${id} has Guild ${version} and the repository of the profile has ${reference}`,
      command: `npx --no guild update (in ${root})`,
    });
  }
  return problems;
}

/** The declared version; for a file or an address, which name no version, the one of the Guild files. */
function versionIn(repository: string): { version: string; declared: boolean } | undefined {
  const manifest = readJson<PackageFile>(join(repository, 'package.json'));
  const declared =
    manifest?.dependencies?.[GUILD_PACKAGE] ?? manifest?.devDependencies?.[GUILD_PACKAGE];
  if (declared && !declared.includes(':')) return { version: declared, declared: true };
  const version = readJson<PackageFile>(join(repository, '.guild', 'manifest.json'))?.version;
  return version ? { version, declared: false } : undefined;
}

const LOCKFILES = {
  'pnpm-lock.yaml': 'pnpm install',
  'yarn.lock': 'yarn install',
  'bun.lock': 'bun install',
  'bun.lockb': 'bun install',
};

/** `templates/guild/bootstrap.mjs` has the same rule, because it runs before Guild is installed. */
export function installCommand(repository: string): string {
  const found = Object.entries(LOCKFILES).find(([file]) => existsSync(join(repository, file)));
  return found?.[1] ?? 'npm install';
}

function readJson<T>(file: string): T | undefined {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch (error) {
    throw new Error(`${file} is not valid JSON`, { cause: error });
  }
}
