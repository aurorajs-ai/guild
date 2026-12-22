import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Folder with the files that Guild installs in a repository. */
export const TEMPLATES = fileURLToPath(new URL('../templates', import.meta.url));

export function packageVersion(): string {
  const manifest = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  return (JSON.parse(manifest) as { version: string }).version;
}
