import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { claudeProblems } from '../../src/check/claude.js';

const SHOP = join('/projects', 'shop');
// Output of `claude plugin list --json` 2.1.356, with other names, paths and dates.
const RECORDED = readFileSync(new URL('../fixtures/plugin-list.json', import.meta.url), 'utf8');

/** Answers as the `claude` command would; undefined means that it could not run. */
function claude(answers: { version?: string; plugins?: string } = {}) {
  const { version = '2.1.356 (Claude Code)\n', plugins = RECORDED } = answers;
  return async (command: string) => (command === 'claude --version' ? version : plugins);
}

type Plugin = Record<string, unknown>;
const list = (...plugins: Plugin[]) => JSON.stringify(plugins);
const superpowers = (values: Plugin = {}): Plugin => ({
  id: 'superpowers@claude-plugins-official',
  version: '7.0.2',
  scope: 'user',
  enabled: true,
  ...values,
});

const problemsOf = (plugins: string) => claudeProblems(claude({ plugins }), [SHOP]);

describe('Claude Code', () => {
  it.each(['2.1.139', '2.1.356', '2.2.0', '3.0.0'])('accepts %s', async (version) => {
    expect(await claudeProblems(claude({ version }), [SHOP])).toEqual([]);
  });

  it.each(['2.1.138', '2.0.999', '1.9.0'])('reports %s with both versions', async (version) => {
    expect(await claudeProblems(claude({ version: `${version} (Claude Code)` }), [SHOP])).toEqual([
      {
        tool: 'Claude Code',
        status: 'old',
        message: `Claude Code is ${version} and Guild needs 2.1.139 or later`,
        command: 'claude update',
      },
    ]);
  });
});

describe('Superpowers', () => {
  it('reads the recorded list', async () => {
    expect(await problemsOf(RECORDED)).toEqual([]);
  });

  it('accepts a newer version', async () => {
    expect(await problemsOf(list(superpowers({ version: '10.0.0' })))).toEqual([]);
  });

  it('reports that it is absent', async () => {
    expect(await problemsOf('[]')).toEqual([
      {
        tool: 'Superpowers',
        status: 'missing',
        message: 'Superpowers is not installed',
        command: 'claude plugin install superpowers@claude-plugins-official',
      },
    ]);
  });

  it('reports that it is disabled', async () => {
    expect(await problemsOf(list(superpowers({ enabled: false })))).toEqual([
      {
        tool: 'Superpowers',
        status: 'disabled',
        message: 'Superpowers is installed but not enabled',
        command: 'claude plugin enable superpowers@claude-plugins-official',
      },
    ]);
  });

  it('reports an old version and the scope to update', async () => {
    const old = superpowers({ version: '6.9.9', scope: 'project', projectPath: SHOP });

    expect(await problemsOf(list(old))).toEqual([
      {
        tool: 'Superpowers',
        status: 'old',
        message: 'Superpowers is 6.9.9 and Guild needs 7.0.2 or later',
        command: 'claude plugin update superpowers@claude-plugins-official --scope project',
      },
    ]);
  });

  it('accepts several installations when one that is enabled is new enough', async () => {
    const old = superpowers({ version: '6.0.0', scope: 'project', projectPath: SHOP });

    expect(await problemsOf(list(old, superpowers()))).toEqual([]);
  });

  it('accepts another marketplace and names it in the command', async () => {
    const other = { id: 'superpowers@superpowers-marketplace' };

    expect(await problemsOf(list(superpowers(other)))).toEqual([]);
    expect(await problemsOf(list(superpowers({ ...other, enabled: false })))).toMatchObject([
      { command: 'claude plugin enable superpowers@superpowers-marketplace' },
    ]);
  });

  it('ignores the installation of another project', async () => {
    const other = superpowers({ scope: 'project', projectPath: join('/projects', 'other') });

    expect(await problemsOf(list(other))).toMatchObject([{ status: 'missing' }]);
  });

  it.each(['not json', '{}', '[{"id":"superpowers@x"}]', list(superpowers({ version: 'unknown' }))])(
    'says that it could not check the output %s',
    async (plugins) => {
      expect(await problemsOf(plugins)).toEqual([
        {
          tool: 'Superpowers',
          status: 'unknown',
          message: 'Superpowers could not be checked: the plugin list of Claude Code was not understood',
        },
      ]);
    },
  );
});

it('does not say that something is missing when `claude` is not found', async () => {
  const problems = await claudeProblems(async () => undefined, [SHOP]);

  expect(problems).toEqual([
    {
      tool: 'Claude Code',
      status: 'unknown',
      message: 'Claude Code could not be checked: the command "claude" did not run',
    },
    {
      tool: 'Superpowers',
      status: 'unknown',
      message: 'Superpowers could not be checked: the command "claude" did not run',
    },
  ]);
});
