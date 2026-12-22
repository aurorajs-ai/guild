import { isMap, isScalar, isSeq, parseDocument, type Document } from 'yaml';
import { parseProfile, type Person, type Repository } from './parse.js';

type Path = (string | number)[];

/**
 * Records the answer of one value and removes its pending entry. Returns the new text of the profile,
 * with its comments and its order, and throws `ProfileError` when the result is not valid.
 */
export function setValue(text: string, key: string, value: unknown): string {
  return edit(text, (document) => {
    const path = pathOf(document, key);
    createGroups(document, path);
    const current = document.getIn(path, true);
    // Changing the scalar in place keeps the comment and the quotes beside it.
    if (isScalar(current) && typeof value !== 'object') current.value = value;
    else document.setIn(path, document.createNode(value));

    const index = pendingIndex(document, key);
    if (index >= 0) document.deleteIn(['pending', index]);
  });
}

/** Records who must answer a value that nobody knows yet. Returns the new text of the profile. */
export function setPending(text: string, key: string, owner: string): string {
  return edit(text, (document) => {
    if (document.getIn(pathOf(document, key)) != null) {
      throw new Error(`${key} already has an answer`);
    }
    const index = pendingIndex(document, key);
    if (index >= 0) document.setIn(['pending', index, 'owner'], owner);
    else append(document, 'pending', { key, owner });
  });
}

/** Adds a person or a repository after the recorded ones. Returns the new text of the profile. */
export function addPerson(text: string, person: Person): string {
  return edit(text, (document) => append(document, 'team', person));
}

export function addRepository(text: string, repository: Repository): string {
  return edit(text, (document) => append(document, 'repos', repository));
}

function append(document: Document, list: string, entry: object): void {
  const entries = document.get(list);
  if (isSeq(entries) && entries.items.length > 0) entries.add(document.createNode(entry));
  else document.set(list, document.createNode([entry]));
}

function edit(text: string, change: (document: Document) => void): string {
  parseProfile(text);
  const document = parseDocument(text);
  change(document);
  const result = document.toString({ lineWidth: 0 });
  parseProfile(result);
  return text.includes('\r\n') ? result.replaceAll(/\r?\n/g, '\r\n') : result;
}

/** Turns `repos.back.commands.test` into the path of the node, with the position of `back`. */
function pathOf(document: Document, key: string): Path {
  const [first = '', id, ...rest] = key.split('.');
  if (first !== 'repos' || id === undefined) return key.split('.');
  const index = indexIn(document, 'repos', 'id', id);
  if (index < 0) throw new Error(`repos.${id} is not a repository of the profile`);
  return ['repos', index, ...rest];
}

/** A group written without content, such as `triage:`, holds null and cannot receive a key. */
function createGroups(document: Document, path: Path): void {
  for (let length = 1; length < path.length; length += 1) {
    const group = path.slice(0, length);
    if (document.getIn(group) == null) document.setIn(group, document.createNode({}));
  }
}

function pendingIndex(document: Document, key: string): number {
  return indexIn(document, 'pending', 'key', key);
}

function indexIn(document: Document, list: string, field: string, value: string): number {
  const entries = document.get(list);
  if (!isSeq(entries)) return -1;
  return entries.items.findIndex((entry) => isMap(entry) && entry.get(field) === value);
}
