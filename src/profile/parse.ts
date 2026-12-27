import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Node } from 'yaml';
import { PROFILE_VALUES, type ValueType } from './schema.js';

export type Command = { run: string; verified?: string } | { notApplicable: string };

export interface Person {
  id: string;
  name: string;
  github: string;
}

export interface Port {
  /** Variable that gives the port to the application. */
  name: string;
  port: number;
}

export interface Repository {
  id: string;
  path?: string | null;
  branch?: string | null;
  owner?: string | null;
  commands?: Record<string, Command | null | undefined> | null;
  worktree?: { prepare?: Command | null } | null;
  ports?: Port[] | null;
}

export interface Pending {
  key: string;
  owner: string;
}

/** A valid profile. A value without an answer is absent or null. */
export interface Profile {
  schema: 1;
  project?: {
    name?: string | null;
    purpose?: string | null;
    users?: string | null;
    language?: string | null;
    terms?: { term: string; meaning: string }[] | null;
    lead?: string | null;
  } | null;
  team?: Person[] | null;
  host?: 'github' | null;
  repos?: Repository[] | null;
  architecture?: { summary?: string | null; needsApproval?: string[] | null } | null;
  triage?: { minor?: string | null; medium?: string | null; complex?: string | null } | null;
  security?: { surface?: string[] | null } | null;
  environments?: string[] | null;
  externalSystems?: string[] | null;
  dates?: { date: string; meaning: string }[] | null;
  businessRules?: string[] | null;
  pending?: Pending[] | null;
}

export interface ProfileIssue {
  /** Place of the error in the profile; empty when the text is not YAML. */
  key: string;
  line: number;
  column: number;
  message: string;
}

export class ProfileError extends Error {
  constructor(readonly issues: ProfileIssue[]) {
    super(
      issues
        .map(({ key, line, column, message }) =>
          [`${line}:${column}`, key && `${key}:`, message].filter(Boolean).join(' '),
        )
        .join('\n'),
    );
    this.name = 'ProfileError';
  }
}

type MaybeNode = Node | null | undefined;
type Check = (node: Node, key: string) => void;

const IDENTIFIER = /^[a-z0-9][a-z0-9-]*$/i;
/** Windows does not tell small letters from capitals in a variable. */
const VARIABLE = /^[A-Z_][A-Z0-9_]*$/;
/** Place for a port in the start command. `${NAME}` belongs to the shell. */
export const PLACE = /(?<!\$)\{(\w+)\}/g;

/** Reads a profile. Values without an answer are accepted; anything invalid throws `ProfileError`. */
export function parseProfile(text: string): Profile {
  const lines = new LineCounter();
  const document = parseDocument(text, { lineCounter: lines, prettyErrors: false });
  const issues: ProfileIssue[] = [];

  function reportAt(offset: number, key: string, message: string): void {
    const { line, col } = lines.linePos(offset);
    issues.push({ key, line: Math.max(line, 1), column: Math.max(col, 1), message });
  }
  const report = (node: MaybeNode, key: string, message: string): void =>
    reportAt(node?.range?.[0] ?? 0, key, message);

  for (const error of document.errors) reportAt(error.pos[0], '', error.message);
  if (issues.length > 0) throw new ProfileError(issues);

  const root = document.contents;
  const teamIds = identifiers(root, 'team');
  const repoIds = identifiers(root, 'repos');

  const plainText: Check = (node, key) => {
    if (textOf(node) === undefined) report(node, key, 'must be text');
  };

  const identifier: Check = (node, key) => {
    if (!IDENTIFIER.test(textOf(node) ?? '')) {
      report(node, key, 'must have only letters, digits and hyphens');
    }
  };

  const date: Check = (node, key) => {
    if (!isDate(textOf(node) ?? '')) report(node, key, 'must be a date such as 2027-01-31');
  };

  const literal =
    (expected: string | number): Check =>
    (node, key) => {
      if (!isScalar(node) || node.value !== expected) report(node, key, `must be ${expected}`);
    };

  const personNamed =
    (nameOf: (key: string) => string): Check =>
    (node, key) => {
      const id = textOf(node);
      if (id === undefined) report(node, key, 'must be a person of the team');
      else if (!teamIds.includes(id)) report(node, nameOf(key), `"${id}" is not in the team`);
    };

  const list =
    (item: Check): Check =>
    (node, key) => {
      if (!isSeq(node)) return report(node, key, 'must be a list');
      node.items.forEach((entry, index) => {
        const entryKey = `${key}[${index}]`;
        if (isEmpty(entry as MaybeNode)) report((entry as MaybeNode) ?? node, entryKey, 'is empty');
        else item(entry as Node, entryKey);
      });
    };

  const group =
    (fields: Record<string, Check>, required: readonly string[] = []): Check =>
    (node, key) => {
      if (!isMap(node)) return report(node, key, 'must be a group of keys');
      const at = (name: string): string => (key === '' ? name : `${key}.${name}`);
      const answered = new Set<string>();
      for (const pair of node.items) {
        const keyNode = pair.key as Node;
        const name = isScalar(keyNode) ? String(keyNode.value) : '';
        const check = Object.hasOwn(fields, name) ? fields[name] : undefined;
        if (check === undefined) {
          report(keyNode, at(name), 'unknown key');
          continue;
        }
        const value = pair.value as MaybeNode;
        if (isEmpty(value)) continue;
        answered.add(name);
        check(value as Node, at(name));
      }
      for (const name of required) {
        if (!answered.has(name)) report(node, at(name), 'is required');
      }
    };

  const unique =
    (check: Check, field: string, problem = (value: string) => `duplicated identifier "${value}"`): Check =>
    (node, key) => {
      check(node, key);
      if (!isSeq(node)) return;
      const seen = new Set<string>();
      node.items.forEach((entry, index) => {
        const idNode = isMap(entry) ? (entry.get(field, true) as MaybeNode) : undefined;
        const id = isScalar(idNode) && typeof idNode.value === 'number' ? `${idNode.value}` : textOf(idNode);
        if (id === undefined) return;
        if (seen.has(id)) report(idNode, `${key}[${index}].${field}`, problem(id));
        seen.add(id);
      });
    };

  const command: Check = (node, key) => {
    const before = issues.length;
    group({ run: plainText, verified: date, notApplicable: plainText })(node, key);
    if (issues.length > before || !isMap(node)) return;
    const runs = !isEmpty(node.get('run', true) as MaybeNode);
    const skipped = !isEmpty(node.get('notApplicable', true) as MaybeNode);
    if (runs === skipped) report(node, key, 'must have either "run" or "notApplicable"');
    else if (skipped && node.has('verified')) report(node, key, '"verified" needs "run"');
  };

  const variable: Check = (node, key) => {
    if (!VARIABLE.test(textOf(node) ?? '')) {
      report(node, key, 'must have only capital letters, digits and underscores');
    }
  };

  const portNumber: Check = (node, key) => {
    const port = isScalar(node) ? node.value : undefined;
    if (!Number.isInteger(port) || (port as number) < 1 || (port as number) > 65_535) {
      report(node, key, 'must be a port number between 1 and 65535');
    }
  };

  const repeated = (value: string): string => `"${value}" is repeated`;
  const portList = list(group({ name: variable, port: portNumber }, ['name', 'port']));

  /** Without the list there is nothing to compare: nobody has answered it yet. */
  const declaredPorts: Check = (node, key) => {
    if (!isMap(node)) return;
    const ports = node.get('ports', true);
    const run = node.getIn(['commands', 'start', 'run'], true) as MaybeNode;
    if (!isSeq(ports)) return;
    const names = ports.items.map((port) => (isMap(port) ? port.get('name') : undefined));
    for (const [, name = ''] of (textOf(run) ?? '').matchAll(PLACE)) {
      if (!names.includes(name)) {
        report(run, `${key}.commands.start.run`, `"${name}" is not in the list of ports`);
      }
    }
  };

  const pendingKey: Check = (node, key) => {
    const name = textOf(node);
    if (name === undefined || !isValueKey(name, repoIds)) {
      report(node, key, `"${name ?? ''}" is not a value of the profile`);
    }
  };

  const pendingEntry: Check = (node, key) => {
    const name = isMap(node) ? textOf(node.get('key', true) as MaybeNode) : undefined;
    // The error names the pending value, which says more than its place in the list.
    const owner = personNamed((ownerKey) => name ?? ownerKey);
    group({ key: pendingKey, owner }, ['key', 'owner'])(node, key);
  };

  const person = personNamed((key) => key);

  const checks: Record<ValueType, Check> = {
    text: plainText,
    texts: list(plainText),
    terms: list(group({ term: plainText, meaning: plainText }, ['term', 'meaning'])),
    dates: list(group({ date, meaning: plainText }, ['date', 'meaning'])),
    person,
    people: unique(
      list(group({ id: identifier, name: plainText, github: plainText }, ['id', 'name', 'github'])),
      'id',
    ),
    host: literal('github'),
    repositories: (node, key) => {
      const repository = group({ id: identifier, ...fieldsOf('repository') }, ['id']);
      const complete: Check = (entry, entryKey) => {
        repository(entry, entryKey);
        declaredPorts(entry, entryKey);
      };
      unique(list(complete), 'id')(node, key);
    },
    command,
    ports: unique(unique(portList, 'name', repeated), 'port', repeated),
    server: command,
  };

  /** Turns the keys of the schema, such as `project.name`, into nested groups. */
  function fieldsOf(scope: 'project' | 'repository'): Record<string, Check> {
    const fields: Record<string, Check> = {};
    const groups: Record<string, Record<string, Check>> = {};
    for (const { key, type } of PROFILE_VALUES.filter((value) => value.scope === scope)) {
      const [first = key, second] = key.split('.');
      if (second === undefined) fields[first] = checks[type];
      else (groups[first] ??= {})[second] = checks[type];
    }
    for (const [name, nested] of Object.entries(groups)) fields[name] = group(nested);
    return fields;
  }

  const profile = group(
    {
      schema: literal(1),
      ...fieldsOf('project'),
      pending: unique(list(pendingEntry), 'key'),
    },
    ['schema'],
  );

  if (isEmpty(root)) report(root, 'schema', 'is required');
  else profile(root as Node, '');
  if (issues.length > 0) {
    throw new ProfileError(issues.sort((a, b) => a.line - b.line || a.column - b.column));
  }
  return document.toJS() as Profile;
}

/** Tells whether a key such as `repos.back.commands.test` names a value of this profile. */
function isValueKey(key: string, repoIds: readonly string[]): boolean {
  const [first, id = '', ...rest] = key.split('.');
  if (first === 'repos' && rest.length > 0) {
    return repoIds.includes(id) && hasValue('repository', rest.join('.'));
  }
  return hasValue('project', key);
}

function hasValue(scope: 'project' | 'repository', key: string): boolean {
  return PROFILE_VALUES.some((value) => value.scope === scope && value.key === key);
}

function identifiers(root: MaybeNode, key: string): string[] {
  const entries = isMap(root) ? root.get(key, true) : undefined;
  if (!isSeq(entries)) return [];
  return entries.items.flatMap((entry) =>
    isMap(entry) ? (textOf(entry.get('id', true) as MaybeNode) ?? []) : [],
  );
}

function textOf(node: MaybeNode): string | undefined {
  return isScalar(node) && typeof node.value === 'string' && node.value.trim() !== ''
    ? node.value
    : undefined;
}

function isEmpty(node: MaybeNode): boolean {
  return node === null || node === undefined || (isScalar(node) && node.value === null);
}

function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text);
}
