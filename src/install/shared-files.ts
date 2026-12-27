import jsonc from 'jsonc-parser';
import { GUILD_PACKAGE as PACKAGE } from '../package.js';
import { SESSION_START_HOOK } from '../session-start-hook.js';

/*
 * Files that Guild and the project share. Each function receives the current text, or undefined when the
 * file does not exist, and returns the text with only the entries of Guild changed.
 */

type Text = string | undefined;
type Json = Record<string, unknown>;

const METHOD_REFERENCE = '@.guild/method.md';
const STATUS_LINE = { type: 'command', command: 'node .guild/status-line.mjs' } as const;

const BLOCK_START = '# guild:begin (written by Guild, do not edit)';
const BLOCK_END = '# guild:end';

/** Declares the exact version of Guild in `package.json`. */
export function withGuildDependency(current: Text, version: string): string {
  const text = current ?? '{\n  "private": true\n}\n';
  const manifest = parseObject(text);
  const section =
    ['dependencies', 'devDependencies'].find((name) => PACKAGE in ((manifest[name] ?? {}) as Json)) ??
    'devDependencies';
  const declared = (manifest[section] as Json | undefined)?.[PACKAGE];
  // A path or an address, such as `file:guild.tgz`, is a deliberate choice of the project.
  if (typeof declared === 'string' && declared.includes(':')) return text;
  if (manifest[section] === undefined) return modify(text, [section], { [PACKAGE]: version });
  return modify(text, [section, PACKAGE], version, {
    getInsertionIndex: (names) => names.filter((name) => name < PACKAGE).length,
  });
}

/** Ignores what Guild keeps on each machine, the worktrees, the installed packages and the nested repositories. */
export function withGitignoreBlock(current: Text, nested: readonly string[]): string {
  const eol = eolOf(current);
  const block = [
    BLOCK_START,
    '/.guild/local.yaml',
    '/.guild/board/',
    '/.guild/open-board/',
    '/.claude/worktrees/',
    'node_modules/',
    ...nested.map((path) => `/${path}/`),
    BLOCK_END,
  ].join(eol);
  if (current === undefined) return block + eol;

  const starts = current.split(BLOCK_START).length - 1;
  const ends = current.split(BLOCK_END).length - 1;
  if (starts === 0 && ends === 0) return appended(current, block);

  const start = current.indexOf(BLOCK_START);
  const end = current.indexOf(BLOCK_END);
  // Nobody can say which rules of a damaged block belong to the project.
  if (starts !== 1 || ends !== 1 || end < start) {
    throw new Error(
      `has a damaged Guild block. Leave one line "${BLOCK_START}" and, after it, one line "${BLOCK_END}", ` +
        'with the rules of the project outside of them',
    );
  }
  return current.slice(0, start) + block + current.slice(end + BLOCK_END.length);
}

/** Makes Claude Code read the method of Guild together with the instructions of the project. */
export function withMethodReference(current: Text): string {
  if (current?.split(/\r?\n/).some((line) => line.trim() === METHOD_REFERENCE)) return current;
  return appended(current ?? '', METHOD_REFERENCE);
}

/** Adds the session-start hook, and the status line when the project has no other. */
export function withClaudeSettings(current: Text): string {
  let text = current ?? '{}\n';
  const settings = parseObject(text);

  const groups = ((settings.hooks as Json | undefined)?.SessionStart ?? []) as {
    hooks?: unknown[];
  }[];
  const place = groups
    .flatMap((group, index) => (group.hooks ?? []).map((hook, position) => ({ index, position, hook })))
    .find(({ hook }) => JSON.stringify(hook).includes('.guild/bootstrap.mjs'));
  text = place
    ? modify(text, ['hooks', 'SessionStart', place.index, 'hooks', place.position], SESSION_START_HOOK)
    : modify(
        text,
        ['hooks', 'SessionStart', groups.length],
        { hooks: [SESSION_START_HOOK] },
        { isArrayInsertion: true },
      );

  const statusLine = settings.statusLine;
  if (statusLine == null || JSON.stringify(statusLine).includes('.guild/status-line.mjs')) {
    text = modify(text, ['statusLine'], STATUS_LINE);
  }
  return text;
}

function parseObject(text: string): Json {
  const errors: jsonc.ParseError[] = [];
  const value: unknown = jsonc.parse(text, errors, { allowTrailingComma: true });
  if (errors.length > 0 || typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('is not valid JSON');
  }
  return value as Json;
}

function modify(
  text: string,
  path: jsonc.JSONPath,
  value: unknown,
  options: jsonc.ModificationOptions = {},
): string {
  const node = jsonc.findNodeAtLocation(jsonc.parseTree(text) as jsonc.Node, path);
  // Without this check, a second run would rewrite the format of an entry that is already right.
  if (node && !options.isArrayInsertion && sameJson(jsonc.getNodeValue(node), value)) return text;

  const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? '  ';
  const formattingOptions = {
    insertSpaces: !indent.startsWith('\t'),
    tabSize: indent.length,
    eol: eolOf(text),
  };
  return jsonc.applyEdits(text, jsonc.modify(text, path, value, { formattingOptions, ...options }));
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function appended(text: string, addition: string): string {
  const eol = eolOf(text);
  if (text.trim() === '') return addition + eol;
  return `${text}${text.endsWith('\n') ? '' : eol}${eol}${addition}${eol}`;
}

function eolOf(text: Text): string {
  return text?.includes('\r\n') ? '\r\n' : '\n';
}
