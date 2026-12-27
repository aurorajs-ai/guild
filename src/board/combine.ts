import { basename, dirname } from 'node:path';

export interface Entry {
  mode: string;
  /** Identifier of the content in Git. */
  blob: string;
}

/** Files of a version of the board, by path. */
export type Version = ReadonlyMap<string, Entry>;

export interface Combination {
  /** Edits that go on the version of the team. Undefined removes the file. */
  accepted: Map<string, Entry | undefined>;
  /** Files whose edit met another version of the same task. */
  refused: string[];
  /** Old and new number of the tasks and decisions that were renumbered. */
  renumbered: Map<string, string>;
}

export interface Contents {
  read(blob: string): string;
  write(text: string): string;
  /** Whether the team has the files of the board in that place. */
  isInside(file: string): boolean;
}

/**
 * Puts the edits of a folder on the version of the team, one task at a time. `base` is the version from which the
 * folder was made.
 */
export function combine(base: Version, ours: Version, theirs: Version, contents: Contents): Combination {
  const result: Combination = { accepted: new Map(), refused: [], renumbered: new Map() };
  const edited = changedFiles(base, ours);
  const inBase = idsOf(base);
  const inTheirs = idsOf(theirs);
  const changedThere = new Set(changedFiles(base, theirs).map(idOf));
  const taken = new Set([...inBase, ...inTheirs, ...idsOf(ours)]);

  // A file that appears is a new task, unless it replaces the file of that task, as a new title does.
  const kept = new Set([...base.keys()].filter((file) => ours.has(file)).map(idOf));
  const isNew = (file: string): boolean => !base.has(file) && (!inBase.has(idOf(file)) || kept.has(idOf(file)));

  const accept = (file: string, entry = ours.get(file)): void => void result.accepted.set(file, entry);
  const groups = (files: string[]): [string, string[]][] =>
    [...new Set(files.map(idOf))].map((id) => [id, files.filter((file) => idOf(file) === id)]);
  const isThere = (files: string[]): boolean => files.every((file) => theirs.get(file)?.blob === ours.get(file)?.blob);

  for (const [id, files] of groups(edited.filter((file) => !isNew(file)))) {
    if (isThere(files)) continue;
    if (changedThere.has(id)) result.refused.push(...files);
    else files.forEach((file) => accept(file));
  }

  // The parents go first, because the number of a subtask starts with the one of its parent.
  const created = groups(edited.filter(isNew)).sort(([one], [other]) => one.length - other.length);
  for (const [id, files] of created) {
    if (isThere(files)) continue;
    // The team moved the folder, and nobody would see a task in the old one.
    if (!files.every(contents.isInside)) {
      result.refused.push(...files);
      continue;
    }
    const [first] = files;
    if (id === first && isDecision(first)) {
      // Its name is only its title, and two people can write the same one.
      const others = [...ours.keys()].filter((file) => file !== first);
      accept(freePath(first, [...theirs.keys(), ...result.accepted.keys(), ...others]), ours.get(first));
      continue;
    }
    const parent = [...result.renumbered.keys()].find((old) => id.startsWith(`${old}.`));
    if (parent === undefined && !inBase.has(id) && !inTheirs.has(id)) {
      files.forEach((file) => accept(file));
    } else if (/\d$/.test(id)) {
      const next = parent === undefined ? freeId(id, taken) : result.renumbered.get(parent)! + id.slice(parent.length);
      taken.add(next);
      result.renumbered.set(id, next);
      for (const file of files) {
        const entry = ours.get(file)!;
        const text = contents.read(entry.blob).replace(/^id:.*$/m, (line) => replaceId(line, id, next));
        const name = next + basename(file).slice(id.length);
        accept(`${dirname(file)}/${name}`, { ...entry, blob: contents.write(text) });
      }
    } else {
      result.refused.push(...files);
    }
  }

  // A decision has its number only inside the file, so the same number can be in two files.
  const isNewDecision = ([file, entry]: [string, Entry | undefined]): boolean =>
    entry !== undefined && !base.has(file) && isDecision(file);
  const decisions = [...result.accepted].filter(isNewDecision) as [string, Entry][];
  if (decisions.length > 0) {
    const numbers = (version: Version): string[] =>
      [...version].filter(([file]) => isDecision(file)).flatMap(([, { blob }]) => decisionIn(contents.read(blob)) ?? []);
    const [known, there] = [new Set(numbers(base)), new Set(numbers(theirs))];
    const used = new Set([...known, ...there, ...numbers(ours)]);
    for (const [file, entry] of decisions) {
      const text = contents.read(entry.blob);
      const id = decisionIn(text);
      if (id === undefined) continue;
      if (known.has(id)) {
        // It only changes its place, as an archive does. If the team changed it, it stays where it was.
        if (result.refused.some((other) => base.has(other) && decisionIn(contents.read(base.get(other)!.blob)) === id)) {
          result.accepted.delete(file);
          result.refused.push(file);
        }
        continue;
      }
      if (!there.has(id)) continue;
      const next = freeId(id, used);
      used.add(next);
      result.renumbered.set(id, next);
      accept(file, { ...entry, blob: contents.write(text.replace(/^id:.*$/m, (line) => replaceId(line, id, next))) });
    }
  }

  // Before, nobody here had seen another one with that number, so the links are to the new one.
  const links = [...result.renumbered].filter(([id]) => !inBase.has(id));
  for (const [file, entry] of result.accepted) {
    if (!entry || links.length === 0) continue;
    const text = contents.read(entry.blob);
    const linked = text.replace(LINKS, (part) =>
      // At the same time, because the new number of one can be the old one of another.
      part.replace(/[a-z][\w-]*-\d+(\.\d+)*/gi, (id) => {
        const next = links.find(([old]) => old === id.toLowerCase())?.[1];
        return next === undefined ? id : replaceId(id, id, next);
      }),
    );
    if (linked !== text) accept(file, { ...entry, blob: contents.write(linked) });
  }
  return result;
}

/** Where a file names other tasks and decisions. The last one is below a question whose answer became a decision. */
const LINKS =
  /^(?:(?:parent_task_id|dependencies|decisions|superseded_by|source_question):.*(?:\r?\n[ \t]*- .*)*|Decision: decision-\d+ <!-- promotion)/gm;

const isDecision = (file: string): boolean => /(^|\/)decisions\/[^/]+\.md$/.test(file);

function decisionIn(text: string): string | undefined {
  return /^id:[ \t]*['"]?(decision-\d+)\b/im.exec(text)?.[1]?.toLowerCase();
}

/** The task of a file. A new title or an archive changes the path of its file, and it is the same task. */
export function idOf(file: string): string {
  return /^([a-z][\w-]*-\d+(?:\.\d+)*) - .*\.md$/i.exec(basename(file))?.[1]?.toLowerCase() ?? file;
}

function idsOf(version: Version): Set<string> {
  return new Set([...version.keys()].map(idOf));
}

export function changedFiles(from: Version, to: Version): string[] {
  return [...new Set([...from.keys(), ...to.keys()])].filter((file) => from.get(file)?.blob !== to.get(file)?.blob);
}

function freeId(id: string, taken: ReadonlySet<string>): string {
  let next = id;
  while (taken.has(next)) {
    next = next.replace(/\d+$/, (digits) => String(Number(digits) + 1).padStart(digits.length, '0'));
  }
  return next;
}

/** Some systems do not distinguish the case of a name, so a path that differs only in that is not free. */
function freePath(file: string, others: readonly string[]): string {
  const taken = new Set(others.map((other) => other.toLowerCase()));
  const isFree = (path: string): boolean => !taken.has(path.toLowerCase());
  let path = file;
  for (let number = 2; !isFree(path); number++) path = file.replace(/\.md$/, `-${number}.md`);
  return path;
}

/** Changes only the numbers, so the prefix keeps its capital letters. */
function replaceId(text: string, id: string, next: string): string {
  const numbers = (value: string): string => /[\d.]+$/.exec(value)![0];
  return text.replace(new RegExp(`${numbers(id).replaceAll('.', '\\.')}(?=\\D*$)`), numbers(next));
}
