import { join } from 'node:path';
import { commitAll, git, repository, write } from '../install/project.js';

export interface Values {
  /** YAML of `worktree.prepare`, of `ports`, of `commands.start` and of `commands.test`. */
  prepare?: string;
  ports?: string;
  start?: string;
  test?: string;
}

/** Text of a profile with one repository. */
export function profileWith({ prepare, ports, start, test }: Values = {}): string {
  return `schema: 1
repos:
  - id: shop
    path: .
    branch: main
${prepare === undefined ? '' : `    worktree: { prepare: ${prepare} }\n`}${
    ports === undefined ? '' : `    ports: ${ports}\n`
  }    commands: { start: ${start ?? 'null'}, test: ${test ?? 'null'} }
`;
}

/** Creates a clone in the main branch, with its remote. */
export function shopWith(folder: string, values: Values = {}): { shop: string; remote: string } {
  const remote = join(folder, 'remote.git');
  git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
  const shop = repository(join(folder, 'my shop'));
  git(shop, 'config', 'user.name', 'Guild');
  git(shop, 'config', 'user.email', 'guild@example.com');
  // Git for Windows changes the line endings by itself.
  git(shop, 'config', 'core.autocrlf', 'false');
  git(shop, 'switch', '--quiet', '--create', 'main');
  write(join(shop, '.gitignore'), '/.claude/worktrees/\nlocal/\n*.local\nprepared.txt\n');
  write(join(shop, '.guild/profile.yaml'), profileWith(values));
  write(join(shop, 'app.js'), 'app\n');
  commitAll(shop);
  git(shop, 'remote', 'add', 'origin', remote);
  git(shop, 'push', '--quiet', '--set-upstream', 'origin', 'main');
  return { shop, remote };
}
