import { join } from 'node:path';
import { commitAll, git, repository, write } from '../install/project.js';

export const PROFILE = `schema: 1
repos:
  - { id: shop, path: ., branch: main }
`;
export const CONFIG = `project_name: "shop"
default_status: "To Do"
statuses: ["To Do", "Queued", "In Progress", "Blocked", "Done"]
labels: []
date_format: "yyyy-mm-dd"
remote_operations: true
auto_commit: false
check_active_branches: false
task_prefix: "t"
backlog_directory: "backlog"
backlog_data_version: "v2.0.2"
`;

/** Creates a remote with a board and two clones of it. */
export function boardProject(folder: string): { remote: string; ana: string; luis: string } {
  const remote = join(folder, 'remote.git');
  git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
  const ana = repository(join(folder, 'ana'));
  identity(ana);
  git(ana, 'switch', '--quiet', '--create', 'main');
  write(join(ana, '.gitignore'), '/.guild/board/\n');
  write(join(ana, '.guild/profile.yaml'), PROFILE);
  write(join(ana, 'backlog.config.yml'), CONFIG);
  write(join(ana, 'backlog/tasks/.gitkeep'), '');
  write(join(ana, 'app.js'), 'app\n');
  commitAll(ana);
  git(ana, 'remote', 'add', 'origin', remote);
  git(ana, 'push', '--quiet', '--set-upstream', 'origin', 'main');
  const luis = join(folder, 'luis');
  git(folder, 'clone', '--quiet', remote, luis);
  identity(luis);
  return { remote, ana, luis };
}

/** The machine that runs the tests can have no name for its commits. */
function identity(clone: string): void {
  git(clone, 'config', 'user.name', 'Guild');
  git(clone, 'config', 'user.email', 'guild@example.com');
}
