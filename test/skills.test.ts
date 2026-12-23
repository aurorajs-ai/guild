import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { run } from '../src/cli.js';

const SKILLS = new URL('../templates/skills/', import.meta.url);

/** Commands that a skill names, such as `guild profile next`. In a skill, "Guild" is the product. */
function commandsOf(skill: string): { text: string; words: string[] }[] {
  const folder = new URL(`${skill}/`, SKILLS);
  const text = readdirSync(folder)
    .map((file) => readFileSync(new URL(file, folder), 'utf8'))
    .join('\n');
  return [...text.matchAll(/(?:npx [-\w]+ )?(?<![-\w/.])guild((?: [a-z-]+)+)/g)].map(([found, rest]) => ({
    text: found,
    words: (rest ?? '').trim().split(' '),
  }));
}

async function help(): Promise<string> {
  let text = '';
  await run(['--help'], { out: (part) => (text += part), err: () => undefined });
  return text;
}

it('finds the commands of the skills', () => {
  expect(readdirSync(SKILLS).flatMap(commandsOf)).not.toEqual([]);
});

describe.each(readdirSync(SKILLS))('skill %s', (skill) => {
  const commands = commandsOf(skill);

  it('never downloads another package', () => {
    // Without `--no`, npx can download an unrelated package with the same name.
    expect(commands.filter(({ text }) => !text.startsWith('npx --no guild ')).map(({ text }) => text)).toEqual([]);
  });

  it('names only commands that exist', async () => {
    const guild = await help();
    const openspec = execFileSync(
      process.execPath,
      ['node_modules/@fission-ai/openspec/bin/openspec.js', '--help'],
      { encoding: 'utf8', env: { ...process.env, OPENSPEC_TELEMETRY: '0' } },
    );
    const exists = ([command = '', action]: string[]): boolean => {
      if (command === 'openspec' && action) return new RegExp(`^  ${action}\\b`, 'm').test(openspec);
      if (command === 'profile' && action) return new RegExp(`^    ${action}\\b`, 'm').test(guild);
      return new RegExp(`^  ${command}\\b`, 'm').test(guild);
    };

    expect(commands.map(({ words }) => words).filter((words) => !exists(words))).toEqual([]);
  });
});
