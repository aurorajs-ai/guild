# project-installation Specification

## Purpose
Installs Guild in a software project of any technology and keeps it up to date without overwriting
what the project owns.

## Requirements

### Requirement: Supported systems
The `guild` command and its hooks SHALL work on macOS, Linux and native Windows, and MUST NOT require
Bash, WSL or symbolic links created by Guild.

#### Scenario: Installation on native Windows
- **WHEN** a developer runs `guild init` in PowerShell on a machine without WSL
- **THEN** the installation finishes with the same files as on macOS and Linux

### Requirement: Installation in one repository
`guild init` SHALL install Guild in a project with a single code repository, whether the repository
holds one application or several.

#### Scenario: Monorepo
- **WHEN** the developer states that the project has one repository
- **THEN** the profile lists one repository with path `.`
- **AND** the Guild files are written in that repository

### Requirement: Installation in several repositories
`guild init` SHALL install Guild in a coordination repository and in every code repository cloned
inside it. Each code repository MUST record which repository of the project it is and where the
coordination repository is.

#### Scenario: Two code repositories
- **WHEN** the developer declares `back` and `front` as repositories of the project
- **THEN** the profile is written only in the coordination repository
- **AND** the Guild files are written in the coordination repository, `back` and `front`

#### Scenario: Session opened in a code repository
- **WHEN** a developer opens Claude Code inside `back`
- **THEN** the Guild skills and the session-start check are available

#### Scenario: Declared repository not cloned
- **WHEN** a declared repository does not exist at its path
- **THEN** `guild init` installs the others, names the missing one and states how to complete it

#### Scenario: Declared folder without its own Git repository
- **WHEN** a declared path has files and is not a Git repository
- **THEN** `guild init` writes nothing and explains that a monorepo is one repository with path `.`

### Requirement: Coordination repository stays clean
In a project with several repositories, the coordination repository SHALL ignore the nested clones, so
that their content is never committed to it.

#### Scenario: Status after installation
- **WHEN** `guild init` finishes in a project with several repositories
- **THEN** Git in the coordination repository does not report the nested clones as untracked

### Requirement: Single file ownership
Every installed file SHALL belong either to Guild or to the project. In files that both need, such as
the Claude Code settings, `package.json`, `.gitignore` and `CLAUDE.md`, Guild MUST change only its own
entries.

#### Scenario: Existing project instructions
- **WHEN** `guild init` runs in a repository that already has a `CLAUDE.md`
- **THEN** the existing text is unchanged and one reference to the Guild method is added

#### Scenario: Existing hooks
- **WHEN** the Claude Code settings already contain hooks of the project
- **THEN** those hooks are kept and the Guild entry is added

#### Scenario: Shared file with another encoding
- **WHEN** a shared file is not UTF-8
- **THEN** the command names the file and writes nothing

#### Scenario: Damaged Guild block
- **WHEN** the Guild block of `.gitignore` has lost one of its two marks
- **THEN** the command names the file and writes nothing

### Requirement: Status line
Guild SHALL install a Claude Code status line that shows the model, the folder, the Git branch, the number
of changed files and the used context. When the Claude Code settings of the project already have another
status line, Guild MUST keep it.

#### Scenario: Project without a status line
- **WHEN** `guild init` runs in a repository whose settings have no status line
- **THEN** the settings run the status line of Guild

#### Scenario: Project with its own status line
- **WHEN** `guild init` or `guild update` runs in a repository whose settings have another status line
- **THEN** that status line is unchanged

### Requirement: Repeatable installation
Running `guild init` in an installed project SHALL keep every answer already recorded and MUST NOT
duplicate entries.

#### Scenario: Second run
- **WHEN** `guild init` runs twice with the same answers
- **THEN** the second run leaves no change in Git

#### Scenario: Repository added later
- **WHEN** a developer runs `guild init` again and adds a repository
- **THEN** the new repository is installed and the existing profile values are kept

### Requirement: Update replaces only Guild files
`guild update` SHALL replace the files that Guild owns in every cloned repository, remove those that
the new version no longer ships and leave the files of the project unchanged.

#### Scenario: Customized profile
- **WHEN** a project with a completed profile runs `guild update`
- **THEN** the profile and the text of `CLAUDE.md` outside the Guild reference are unchanged

#### Scenario: File removed from Guild
- **WHEN** the new version no longer ships a skill that the previous one installed
- **THEN** the skill is removed from the project

### Requirement: Fixed version for the team
Each repository SHALL declare the exact Guild version in its `package.json`, and Guild SHALL fix the
versions of Backlog.md and OpenSpec that it uses.

#### Scenario: Project without JavaScript
- **WHEN** Guild is installed in a repository without a `package.json`
- **THEN** a minimal private `package.json` is created with the Guild version

#### Scenario: Different versions between repositories
- **WHEN** `back` and the coordination repository declare different Guild versions
- **THEN** `guild check` reports both versions and the command that aligns them
