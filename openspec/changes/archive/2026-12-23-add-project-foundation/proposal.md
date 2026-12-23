# Proposal

## Why

A development method can only be technology-agnostic if each project declares what is specific to it.
Today that knowledge is fixed in the text and code of the Catalyst harness, so no other project can
install it. This change creates the installable base that the method, the board and the dispatcher
will read.

## What Changes

- Add the npm package `@aurorajs.dev/guild` with the `guild` command for macOS, Linux and native
  Windows.
- Add `guild init`. It asks for the structural data (repositories, team, host), writes the initial
  files and supports one or more code repositories. With several, Guild's files are installed in each
  one, because a session opened in a nested repository does not load the skills or hooks of its parent.
- Add the `/guild-setup` skill, a guided interview in Claude Code. It reads the project first, shows
  where each proposed value comes from, asks one question at a time and can be resumed or repeated.
- Add the project profile, `.guild/profile.yaml`. Each mandatory value has a person responsible for
  it, and an unknown value is recorded as pending, never invented.
- Add `guild check`. It reports what is missing, who must answer and how to resolve it, and states
  whether a given repository is ready for work.
- Add a session-start check for Backlog.md, OpenSpec and Superpowers. It warns that Guild will not
  work and prints the install command for each missing tool.
- Add a status line for Claude Code with the model, folder, branch, changed files and used context. It is
  installed only where the project has none.
- Add `guild update`. It replaces the files that Guild owns and leaves project files untouched.

Out of scope: triage and review rules, board statuses, task synchronization and the dispatcher.
This change provides the readiness result; the board change will use it to block the start of a task.

## Capabilities

### New Capabilities

- `project-installation`: installation and update of Guild in a project, including file ownership and
  the supported systems.
- `project-profile`: the data that a project declares, which values are mandatory, who is responsible
  for each and how repositories are described.
- `guided-setup`: the interview that completes the profile from the project's code and its people.
- `readiness-check`: detection of missing data and missing tools, with the person or command that
  resolves each one.

### Modified Capabilities

None.

## Impact

- **Repository**: first source code, tests and continuous integration of Guild, on three systems.
- **Dependencies**: Backlog.md 2 and OpenSpec as pinned npm dependencies; Superpowers as a required
  Claude Code plugin.
- **Installed projects**: they need Node. A project without JavaScript gets a minimal `package.json`
  that fixes the Guild version.
- **Catalyst**: no change. It keeps its current harness.
