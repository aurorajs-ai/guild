import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Name of the package of Guild in npm. */
export const GUILD_PACKAGE = '@aurorajs.dev/guild';

/** Folder of the package of Guild. */
export const PACKAGE_FOLDER = fileURLToPath(new URL('..', import.meta.url));

/** Folder with the files that Guild installs in a repository. */
export const TEMPLATES = fileURLToPath(new URL('../templates', import.meta.url));

export function packageVersion(): string {
  const manifest = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  return (JSON.parse(manifest) as { version: string }).version;
}

/** A package does not have to export its program, so its `package.json` says where it is. */
export function programOf(name: string, program: string, title: string): string {
  const folders = createRequire(join(PACKAGE_FOLDER, 'package.json')).resolve.paths(name) ?? [];
  const found = folders
    .map((folder) => join(folder, name))
    .find((folder) => existsSync(join(folder, 'package.json')));
  if (!found) throw new Error(`${title} is not installed. Install the packages of this repository`);
  const { bin } = JSON.parse(readFileSync(join(found, 'package.json'), 'utf8')) as {
    bin: Record<string, string>;
  };
  return join(found, bin[program]!);
}
