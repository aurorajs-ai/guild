import { describe, expect, it } from 'vitest';
import {
  withClaudeSettings,
  withGitignoreBlock,
  withGuildDependency,
  withMethodReference,
} from '../../src/install/shared-files.js';
import { SESSION_START_HOOK } from '../../src/session-start-hook.js';

const STATUS_LINE = { type: 'command', command: 'node .guild/status-line.mjs' };
const windows = (text: string) => text.replaceAll('\n', '\r\n');

describe('package.json', () => {
  it('is created as a private package when it does not exist', () => {
    expect(withGuildDependency(undefined, '1.2.3')).toBe(
      `{
  "private": true,
  "devDependencies": {
    "@aurorajs.dev/guild": "1.2.3"
  }
}
`,
    );
  });

  it('gets the exact version and keeps the rest of the text', () => {
    const text = `{
    "name": "shop",
    "files": ["dist", "docs"],
    "devDependencies": {
        "vitest": "5.1.2"
    }
}
`;
    expect(withGuildDependency(text, '1.2.3')).toBe(
      text.replace(
        '"devDependencies": {\n',
        '"devDependencies": {\n        "@aurorajs.dev/guild": "1.2.3",\n',
      ),
    );
  });

  it('changes the version where the project declares it', () => {
    const text = '{\n  "dependencies": {\n    "@aurorajs.dev/guild": "^1.0.0"\n  }\n}\n';

    expect(withGuildDependency(text, '1.2.3')).toBe(text.replace('^1.0.0', '1.2.3'));
  });

  it('keeps a version that was installed from a file', () => {
    const text = '{\n  "devDependencies": {\n    "@aurorajs.dev/guild": "file:guild.tgz"\n  }\n}\n';

    expect(withGuildDependency(text, '1.2.3')).toBe(text);
  });
});

describe('.gitignore', () => {
  const block = `# guild:begin (written by Guild, do not edit)
/.guild/local.yaml
/.guild/board/
/.guild/open-board/
/.claude/worktrees/
node_modules/
/back/
# guild:end
`;

  it('is created with the block of Guild', () => {
    expect(withGitignoreBlock(undefined, ['back'])).toBe(block);
  });

  it('keeps the previous text, also without a final line break', () => {
    expect(withGitignoreBlock('dist/', ['back'])).toBe(`dist/\n\n${block}`);
  });

  it('replaces only its block', () => {
    const text = `dist/\n\n${block}\n*.log\n`;

    expect(withGitignoreBlock(text, ['back', 'front'])).toBe(
      text.replace('/back/\n', '/back/\n/front/\n'),
    );
  });
});

describe('a damaged block in .gitignore', () => {
  const [begin, end] = ['# guild:begin (written by Guild, do not edit)', '# guild:end'];

  it.each([
    ['without its end', [begin, 'a', '*.log']],
    ['without its beginning', ['a', end, '*.log']],
    ['with two beginnings', [begin, 'a', '*.log', begin, 'a', end]],
    ['with two ends', [begin, 'a', end, '*.log', end]],
    ['in the wrong order', [end, '*.log', begin]],
  ])('is refused %s, because the rules of the project could be lost', (_, lines) => {
    expect(() => withGitignoreBlock(`${lines.join('\n')}\n`, [])).toThrow('damaged Guild block');
  });
});

describe('CLAUDE.md', () => {
  it('is created with the reference to the method', () => {
    expect(withMethodReference(undefined)).toBe('@.guild/method.md\n');
  });

  it('keeps the text of the project and adds one reference', () => {
    expect(withMethodReference('# Shop\n\nReply in Spanish.\n')).toBe(
      '# Shop\n\nReply in Spanish.\n\n@.guild/method.md\n',
    );
  });
});

describe('Claude Code settings', () => {
  it('are created with the hook and the status line', () => {
    expect(JSON.parse(withClaudeSettings(undefined))).toEqual({
      hooks: { SessionStart: [{ hooks: [SESSION_START_HOOK] }] },
      statusLine: STATUS_LINE,
    });
  });

  it('keep the hooks and the format of the project', () => {
    const own = { matcher: 'startup', hooks: [{ type: 'command', command: 'echo hi' }] };
    const text = `{
  "permissions": { "allow": ["Bash(npm test:*)"] },
  "hooks": {
    "SessionStart": [
      ${JSON.stringify(own)}
    ],
    "Stop": []
  }
}
`;
    const result = withClaudeSettings(text);

    expect(JSON.parse(result).hooks).toEqual({
      SessionStart: [own, { hooks: [SESSION_START_HOOK] }],
      Stop: [],
    });
    expect(result).toContain('  "permissions": { "allow": ["Bash(npm test:*)"] },\n');
  });

  it('keep the status line of the project', () => {
    const own = { type: 'command', command: 'my-status' };

    expect(JSON.parse(withClaudeSettings(JSON.stringify({ statusLine: own }))).statusLine).toEqual(own);
  });

  it('replace an old hook and an old status line of Guild', () => {
    const old = JSON.stringify({
      hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'node .guild/bootstrap.mjs' }] }] },
      statusLine: { type: 'command', command: 'bash -c "node .guild/status-line.mjs"' },
    });

    expect(JSON.parse(withClaudeSettings(old))).toEqual({
      hooks: { SessionStart: [{ hooks: [SESSION_START_HOOK] }] },
      statusLine: STATUS_LINE,
    });
  });
});

describe('every shared file', () => {
  const functions: [string, (text: string | undefined) => string, string][] = [
    ['package.json', (text) => withGuildDependency(text, '1.2.3'), '{\n  "name": "shop"\n}\n'],
    ['.gitignore', (text) => withGitignoreBlock(text, ['back']), 'dist/\n'],
    ['CLAUDE.md', withMethodReference, '# Shop\n'],
    ['settings.json', withClaudeSettings, '{\n  "model": "opus"\n}\n'],
  ];

  it.each(functions)('%s does not change in a second run', (_, change, text) => {
    for (const start of [undefined, text, windows(text)]) {
      const first = change(start);
      expect(change(first)).toBe(first);
    }
  });

  it.each(functions)('%s keeps Windows line endings', (_, change, text) => {
    expect(change(windows(text))).toBe(windows(change(text)));
  });

  it.each(functions.filter(([name]) => name.endsWith('.json')))(
    '%s with invalid JSON is refused',
    (_, change) => {
      expect(() => change('{ "name": ')).toThrow('is not valid JSON');
    },
  );
});
