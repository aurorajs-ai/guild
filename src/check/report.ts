import type { Readiness } from './check.js';

/** Writes the result of `guild check` for a person. */
export function reportText({ repositories, tools, missing, board, developer, team }: Readiness): string {
  const lines: string[] = [];
  if (tools.length > 0) {
    lines.push('Tools:');
    for (const { message, command } of tools) {
      lines.push(`  ${message}`);
      if (command) lines.push(`    ${command}`);
    }
    lines.push('');
  }
  if (missing.length > 0) {
    lines.push('Missing data:');
    for (const { key, meaning, owner, command } of missing) {
      lines.push(`  ${key}: ${meaning}`, `    ${owner ? `@${owner}: ` : ''}${command}`);
    }
    lines.push('');
  }
  if (board.problems.length > 0 || board.notes.length > 0) {
    lines.push('Board:');
    for (const { message, command } of board.problems) {
      lines.push(`  ${message}`);
      if (command) lines.push(`    ${command}`);
    }
    lines.push(...board.notes.map((note) => `  ${note}`), '');
  }
  lines.push('Developer:', ...identityLines(developer, team).map((line) => `  ${line}`), '');
  lines.push('Repositories:');
  for (const { id, ready } of repositories) lines.push(`  ${id}: ${ready ? 'ready' : 'not ready'}`);
  return `${lines.join('\n')}\n`;
}

/** Writes what a developer must know when a session starts; undefined when there is nothing to say. */
export function sessionStartMessage(readiness: Readiness): string | undefined {
  const { missing, developer, team } = readiness;
  // The version of another clone does not affect the work in this one. `guild check` reports it.
  const tools = readiness.tools.filter(({ repo }) => !repo);
  const lines = tools.map(({ message, command }) => `- ${message}${command ? `: ${command}` : ''}`);

  if (tools.some(({ status }) => status !== 'unknown')) {
    return ['Guild will not work until this is solved:', ...lines].join('\n');
  }
  if (lines.length > 0) lines.unshift('Guild could not check all its tools:');

  for (const { message, command } of readiness.board.problems) {
    lines.push(`Guild: ${message}${command ? `: ${command}` : ''}`);
  }
  if (missing.length > 0) {
    const count = missing.length;
    lines.push(
      `Guild: ${count} ${count === 1 ? 'value is' : 'values are'} missing in the profile. Run /guild-setup`,
    );
    const mine = missing.filter(({ owner }) => developer.known && owner === developer.id);
    if (mine.length > 0) lines.push(`Yours: ${mine.map(({ key }) => key).join(', ')}`);

    const others = new Map<string, number>();
    for (const value of missing) {
      if (mine.includes(value)) continue;
      const owner = value.owner ? `@${value.owner}` : 'nobody';
      others.set(owner, (others.get(owner) ?? 0) + 1);
    }
    if (others.size > 0) {
      lines.push(`Others: ${[...others].map(([owner, total]) => `${owner}: ${total}`).join(', ')}`);
    }
    if (!developer.known) lines.push(...identityLines(developer, team));
  }
  return lines.length > 0 ? lines.join('\n') : undefined;
}

function identityLines({ id, known }: Readiness['developer'], team: readonly string[]): string[] {
  if (known) return [`@${id}`];
  const problem = id ? `"${id}" is not in the team` : 'This clone does not say who works in it';
  return [`${problem}: npx --no guild identity <${team.join('|')}>`];
}
