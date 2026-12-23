import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { FileChange } from './changes.js';

/** Where each folder of the templates goes in a repository. */
const TARGETS = { guild: '.guild', skills: '.claude/skills' } as const;

const MANIFEST = '.guild/manifest.json';
const PROJECT_FILES = ['.guild/profile.yaml', '.guild/link.yaml', '.guild/local.yaml'];

interface Manifest {
  version: string;
  files: string[];
}

/** Calculates the files that Guild owns in a repository, and those that this version does not ship. */
export function ownedFileChanges(
  repository: string,
  templates: string,
  version: string,
): FileChange[] {
  const files = new Map<string, string>();
  for (const [source, target] of Object.entries(TARGETS)) {
    const folder = join(templates, source);
    if (!existsSync(folder)) continue;
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = join(entry.parentPath, entry.name);
      // The manifest is versioned, so it has the same separators on every system.
      const name = relative(folder, path).split(sep).join('/');
      files.set(`${target}/${name}`, readFileSync(path, 'utf8'));
    }
  }

  const manifest: Manifest = { version, files: [...files.keys()].sort() };
  const dropped = installedFiles(repository).filter((file) => isOwned(file) && !files.has(file));
  return [
    ...dropped.map((file) => ({ path: join(repository, file) })),
    ...[...files].map(([file, content]) => ({ path: join(repository, file), content })),
    { path: join(repository, MANIFEST), content: `${JSON.stringify(manifest, null, 2)}\n` },
  ];
}

/** Says whether a checkout has the files of Guild, which `init` writes with the block of `.gitignore`. */
export function hasGuildFiles(repository: string): boolean {
  return existsSync(join(repository, MANIFEST));
}

function installedFiles(repository: string): string[] {
  const path = join(repository, MANIFEST);
  if (!existsSync(path)) return [];
  try {
    return (JSON.parse(readFileSync(path, 'utf8')) as Manifest).files;
  } catch (error) {
    throw new Error(`${path} is not valid JSON`, { cause: error });
  }
}

/** The manifest is a file of the repository, so a wrong path in it must not remove project files. */
function isOwned(file: string): boolean {
  if (file.split(/[\\/]/).includes('..') || PROJECT_FILES.includes(file)) return false;
  return file.startsWith('.guild/') || file.startsWith('.claude/skills/guild-');
}
