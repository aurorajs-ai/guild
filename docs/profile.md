# Project profile

`.guild/profile.yaml` holds what Guild must know about a project. The project owns the file and
versions it in Git. A project with several repositories has one profile, in its coordination
repository.

## Example

```yaml
schema: 1
project:
  name: shop
  purpose: Sell spare parts to garages
  users: Garage owners and the sales team
  language: es
  terms:
    - { term: SKU, meaning: One product that can be sold }
  lead: ana
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
host: github
repos:
  - id: back
    path: ./back
    branch: main
    owner: ana
    commands:
      install: { run: npm ci, verified: 2027-01-08 }
      build: { notApplicable: Interpreted service }
      format: { run: npm run format }
      start: { run: npm start }
    worktree:
      prepare: { run: npm ci }
    ports:
      - { name: API_PORT, port: 3000 }
  - id: front
    path: ./front
    branch: main
    owner: luis
    commands:
      install: { run: npm ci }
      build: { run: npm run build }
      test: { run: npm test }
      format: { run: npm run format }
      start: { run: 'npm start -- --port {WEB_PORT}' }
    worktree:
      prepare: { run: npm ci }
    ports:
      - { name: WEB_PORT, port: 4200 }
architecture:
  summary: A web client that calls one API
  needsApproval: [ new module, new dependency ]
triage:
  minor: Change a label
  medium: Add a filter to a list
  complex: Change the payment flow
security:
  surface: [ authentication, payments ]
environments: [ staging, production ]
pending:
  - { key: repos.back.commands.test, owner: ana }
```

A project with one repository has one entry in `repos`, with the path `.`.

## Mandatory values

| Key | Content |
|---|---|
| `project.name` | Name of the project |
| `project.purpose` | Problem that the project solves |
| `project.users` | People who use the product |
| `project.language` | Language that the team works in |
| `project.terms` | List of business terms, each with `term` and `meaning` |
| `team` | List of people, each with `id`, `name` and `github` |
| `project.lead` | Identifier of the person who leads the project |
| `host` | Service that hosts the repositories: `github` |
| `repos` | List of code repositories, each with an `id` |
| `architecture.summary` | Main parts of the system and how they relate |
| `architecture.needsApproval` | List of changes that a person must approve first |
| `triage.minor` | Example of a minor change |
| `triage.medium` | Example of a medium change |
| `triage.complex` | Example of a complex change |
| `security.surface` | List of the parts where a mistake is a security risk |
| `repos.<id>.path` | Path from the root of the repository that holds the profile |
| `repos.<id>.branch` | Main branch |
| `repos.<id>.owner` | Identifier of the person responsible for the repository |
| `repos.<id>.commands.install` | Command that installs the dependencies |
| `repos.<id>.commands.build` | Command that builds the code |
| `repos.<id>.commands.test` | Command that runs the tests |
| `repos.<id>.commands.format` | Command that formats the code |
| `repos.<id>.worktree.prepare` | Command that prepares a new worktree, such as the installation of the dependencies |
| `repos.<id>.ports` | List of the ports that the application uses, each with `name` and `port` |
| `repos.<id>.commands.start` | Command that starts the application |

An empty list means that there are none, and it counts as an answer. `team` and `repos` need at least
one entry.

A command has one of two forms:

- `run`, with the date in `verified` once Guild has proven that it starts.
- `notApplicable`, with the reason.

The `name` of a port is the variable that gives it to the application, in capital letters. The start command can also
name it, as in `--port {WEB_PORT}`, and then the port must be in the list.

## Optional values

| Key | Content |
|---|---|
| `environments` | List of environments where the product runs |
| `externalSystems` | List of external systems that the product depends on |
| `dates` | List of dates that the project must meet, each with `date` and `meaning` |
| `businessRules` | List of the first business rules |

## Missing values

A profile with missing values is valid. The person who must answer each one is the one recorded in
`pending`, otherwise the owner of the repository, otherwise the project lead.

## Errors

Guild refuses a profile with an unknown key, a duplicated identifier, a repeated port, a person outside the team or
an invalid value. The message gives the line and the column of each error.

Do not write credentials in the profile. Write where a secret is kept, never its content.
