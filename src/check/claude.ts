import { exec } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { relative } from 'node:path';
import type { ToolProblem } from './tools.js';

/** The first version that runs a hook with `args`. */
const MINIMUM_CLAUDE_CODE = '2.1.139';
/** The version tested with Guild. */
const MINIMUM_SUPERPOWERS = '7.0.2';
const SUPERPOWERS = 'superpowers@claude-plugins-official';

/** Runs a command and returns its output, or undefined when it could not run. */
export type Run = (command: string) => Promise<string | undefined>;

interface Plugin {
  id: string;
  version: string;
  scope: string;
  enabled: boolean;
  projectPath?: string;
}

/** Runs the `claude` command in a repository. */
export function claudeIn(repository: string): Run {
  return (command) =>
    new Promise((resolve) => {
      // npm installs `claude` as a .cmd file on Windows, and only a shell can start it. The variable
      // stops that shell from running a file of the repository with the same name.
      const env = { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' };
      const child = exec(command, { cwd: repository, env, timeout: 20_000 }, (error, stdout) =>
        resolve(error ? undefined : stdout),
      );
      child.stdin?.end();
    });
}

/** Checks Claude Code and Superpowers for a repository, given the folders of its checkouts. */
export async function claudeProblems(run: Run, checkouts: readonly string[]): Promise<ToolProblem[]> {
  const [version, plugins] = await Promise.all([
    run('claude --version'),
    run('claude plugin list --json'),
  ]);
  return [...claudeCodeProblems(version), ...superpowersProblems(plugins, checkouts)];
}

const NOT_RUN = 'the command "claude" did not run';

function claudeCodeProblems(output: string | undefined): ToolProblem[] {
  const tool = 'Claude Code';
  if (output === undefined) return [unknown(tool, NOT_RUN)];
  const version = /\d+\.\d+\.\d+/.exec(output)?.[0];
  if (!version) return [unknown(tool, 'its version was not understood')];
  if (compare(version, MINIMUM_CLAUDE_CODE) >= 0) return [];
  return [
    {
      tool,
      status: 'old',
      message: `Claude Code is ${version} and Guild needs ${MINIMUM_CLAUDE_CODE} or later`,
      command: 'claude update',
    },
  ];
}

function superpowersProblems(output: string | undefined, checkouts: readonly string[]): ToolProblem[] {
  const tool = 'Superpowers';
  if (output === undefined) return [unknown(tool, NOT_RUN)];
  const plugins = readPlugins(output);
  if (!plugins) return [unknown(tool, 'the plugin list of Claude Code was not understood')];

  const installed = plugins
    .filter(({ projectPath }) => !projectPath || checkouts.some((path) => samePlace(path, projectPath)))
    .sort((a, b) => compare(b.version, a.version));
  const enabled = installed.find((plugin) => plugin.enabled);

  if (enabled) {
    if (compare(enabled.version, MINIMUM_SUPERPOWERS) >= 0) return [];
    return [
      {
        tool,
        status: 'old',
        message: `Superpowers is ${enabled.version} and Guild needs ${MINIMUM_SUPERPOWERS} or later`,
        command: `claude plugin update ${enabled.id} --scope ${enabled.scope}`,
      },
    ];
  }
  if (installed[0]) {
    return [
      {
        tool,
        status: 'disabled',
        message: 'Superpowers is installed but not enabled',
        command: `claude plugin enable ${installed[0].id}`,
      },
    ];
  }
  return [
    {
      tool,
      status: 'missing',
      message: 'Superpowers is not installed',
      command: `claude plugin install ${SUPERPOWERS}`,
    },
  ];
}

/** Reads the installations of Superpowers; undefined when the format is not the known one. */
function readPlugins(output: string): Plugin[] | undefined {
  let list: unknown;
  try {
    list = JSON.parse(output);
  } catch {
    return undefined;
  }
  if (!Array.isArray(list)) return undefined;
  const found = (list as (Partial<Plugin> | null)[]).filter((plugin) =>
    String(plugin?.id).startsWith('superpowers@'),
  );
  const known = found.every(
    (plugin) =>
      /^\d+\.\d+\.\d+/.test(plugin?.version ?? '') &&
      typeof plugin?.scope === 'string' &&
      typeof plugin.enabled === 'boolean',
  );
  return known ? (found as Plugin[]) : undefined;
}

function unknown(tool: ToolProblem['tool'], reason: string): ToolProblem {
  return { tool, status: 'unknown', message: `${tool} could not be checked: ${reason}` };
}

/** Compares two versions by their three numbers. */
function compare(a: string, b: string): number {
  const numbers = (version: string): number[] => version.split(/[.+-]/, 3).map(Number);
  const other = numbers(b);
  return numbers(a).reduce((result, part, index) => result || part - (other[index] ?? 0), 0);
}

/** `relative` ignores the case of the letters on Windows, as its file system does. */
function samePlace(a: string, b: string): boolean {
  return relative(realPath(a), realPath(b)) === '';
}

function realPath(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}
