/** How the value is written. `parse.ts` holds the rule of each type. */
export type ValueType =
  | 'text'
  | 'texts'
  | 'terms'
  | 'dates'
  | 'person'
  | 'people'
  | 'host'
  | 'repositories'
  | 'command'
  | 'ports'
  /** A command that works until somebody stops it, and that can name ports such as `{WEB_PORT}`. */
  | 'server';

export interface ValueDefinition {
  /** Place in the profile; for the scope `repository`, place inside the entry of the repository. */
  key: string;
  type: ValueType;
  scope: 'project' | 'repository';
  mandatory: boolean;
  /** Shown to the person who must answer. */
  meaning: string;
}

const project = { scope: 'project', mandatory: true } as const;
const repository = { scope: 'repository', mandatory: true } as const;
const optional = { scope: 'project', mandatory: false } as const;

/**
 * Every value of the profile, in the order of the interview. Validation and the report of missing data
 * derive from this list. `schema` and `pending` are not here because nobody answers them.
 */
export const PROFILE_VALUES: readonly ValueDefinition[] = [
  { ...project, key: 'project.name', type: 'text', meaning: 'Name of the project' },
  { ...project, key: 'project.purpose', type: 'text', meaning: 'Problem that the project solves' },
  { ...project, key: 'project.users', type: 'text', meaning: 'People who use the product' },
  { ...project, key: 'project.language', type: 'text', meaning: 'Language that the team works in' },
  {
    ...project,
    key: 'project.terms',
    type: 'terms',
    meaning: 'Business terms and what each one means; an empty list when there are none',
  },
  { ...project, key: 'team', type: 'people', meaning: 'People who work in the project' },
  { ...project, key: 'project.lead', type: 'person', meaning: 'Person who leads the project' },
  { ...project, key: 'host', type: 'host', meaning: 'Service that hosts the repositories' },
  { ...project, key: 'repos', type: 'repositories', meaning: 'Code repositories of the project' },
  {
    ...project,
    key: 'architecture.summary',
    type: 'text',
    meaning: 'Main parts of the system and how they relate',
  },
  {
    ...project,
    key: 'architecture.needsApproval',
    type: 'texts',
    meaning: 'Changes that a person must approve first; an empty list when there are none',
  },
  { ...project, key: 'triage.minor', type: 'text', meaning: 'Example of a minor change' },
  { ...project, key: 'triage.medium', type: 'text', meaning: 'Example of a medium change' },
  { ...project, key: 'triage.complex', type: 'text', meaning: 'Example of a complex change' },
  {
    ...project,
    key: 'security.surface',
    type: 'texts',
    meaning: 'Parts where a mistake is a security risk; an empty list when there are none',
  },

  { ...repository, key: 'path', type: 'text', meaning: 'Path from the root of the project' },
  { ...repository, key: 'branch', type: 'text', meaning: 'Main branch' },
  { ...repository, key: 'owner', type: 'person', meaning: 'Person responsible for the repository' },
  {
    ...repository,
    key: 'commands.install',
    type: 'command',
    meaning: 'Command that installs the dependencies',
  },
  { ...repository, key: 'commands.build', type: 'command', meaning: 'Command that builds the code' },
  { ...repository, key: 'commands.test', type: 'command', meaning: 'Command that runs the tests' },
  { ...repository, key: 'commands.format', type: 'command', meaning: 'Command that formats the code' },
  {
    ...repository,
    key: 'worktree.prepare',
    type: 'command',
    meaning: 'Command that prepares a new worktree, such as the installation of the dependencies',
  },
  {
    ...repository,
    key: 'ports',
    type: 'ports',
    meaning: 'Ports that the application uses, each one with its variable; an empty list when there are none',
  },
  { ...repository, key: 'commands.start', type: 'server', meaning: 'Command that starts the application' },

  { ...optional, key: 'environments', type: 'texts', meaning: 'Environments where the product runs' },
  {
    ...optional,
    key: 'externalSystems',
    type: 'texts',
    meaning: 'External systems that the product depends on',
  },
  { ...optional, key: 'dates', type: 'dates', meaning: 'Dates that the project must meet' },
  { ...optional, key: 'businessRules', type: 'texts', meaning: 'First business rules' },
];
