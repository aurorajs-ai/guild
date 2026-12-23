# Tasks

Every task that adds logic starts with a failing test. Files copied from Catalyst enter only with their
tests.

## 1. Package and proof on three systems

- [x] 1.1 Create the TypeScript package `@aurorajs.dev/guild` with the `guild` command and Vitest; verify that the build, the tests and `guild --version` succeed
- [x] 1.2 Add a GitHub Actions workflow that builds and tests on macOS, Linux and Windows without WSL; verify with a green run on the three (needs a GitHub repository created by the owner)
  - First green run on the three systems, with macOS on arm64: run 51180125278, on 2026-12-22.
- [x] 1.3 Prove on native Windows, macOS and Linux that a `SessionStart` hook can run a Node file of the project; record the exact hook entry in `design.md`

## 2. Profile

- [x] 2.1 Define the declarative schema of values with key, type, scope, meaning and mandatory flag; verify with a test that every value named in the `project-profile` spec exists
- [x] 2.2 Implement reading and validation with the position of each error; verify with tests for unknown key, duplicated identifier, unknown person and invalid value
- [x] 2.3 Implement missing values and their responsible person; verify with tests for the three levels: recorded, repository owner and lead
- [x] 2.4 Implement writes that keep comments and order; verify with a test that compares the whole file
- [x] 2.5 Implement the search for the project from any repository; verify with tests on one repository, on nested repositories and with a missing coordination clone
- [x] 2.6 Document the profile in `docs/profile.md`; verify with a test that validates its example

## 3. Installation

- [x] 3.1 Implement Guild-owned files and `manifest.json`; verify with a test that a file dropped by a version is removed
- [x] 3.2 Implement the entries in `package.json`, `.gitignore`, `CLAUDE.md` and Claude Code settings; verify with tests on files with previous content and on a second run without changes
- [x] 3.3 Implement `guild init` with questions and with an answers file; verify the scenarios of one repository, several, one not cloned and a missing answer without a terminal
- [x] 3.4 Implement `guild update` in every cloned repository; verify that the profile and the project text do not change
- [x] 3.5 Document installation and update in `README.md`; verify by following it in an empty temporary project
- [x] 3.6 Install `.guild/status-line.mjs`, moved from `.claude/scripts/` of this repository, and its settings entry; verify with tests on settings without a status line, with another one and on a second run, and on the three systems that the entry runs

## 4. Readiness

- [x] 4.1 Implement the check of Backlog.md, OpenSpec, Guild and the minimum Claude Code version (2.1.139); verify with tests for absent, different, old and correct versions
- [x] 4.2 Implement the check of Superpowers from a recorded plugin list; verify absent, disabled, old, newer, several scopes and `claude` not found
- [x] 4.3 Implement the local identity of the developer; verify absent, unknown and valid identities
- [x] 4.4 Implement `guild check` with text, `--repo`, `--json` and exit code; verify every scenario of the `readiness-check` spec that concerns the command
- [x] 4.5 Implement `.guild/bootstrap.mjs` and the session-start message; verify without installed packages, with a missing tool, with missing data and with everything available

## 5. Guided setup

- [x] 5.1 Implement `guild profile next`, `set`, `pending` and `skip`; verify with a test that completes a profile from start to end and one that resumes it
- [x] 5.2 Implement `guild profile verify`; verify on the three systems a command that passes, one that fails and one that does not exist
  - Green on the three systems, with macOS on arm64: run 51190374662.
- [x] 5.3 Write the `/guild-setup` skill; verify by hand an existing project, an interrupted interview, an empty project and a single repository, and record the results in the change

## 6. Integration

- [x] 6.1 Test the complete path (`init`, profile, `check`, `update`) from the packed npm file, with one repository and with three; verify on the three systems
  - Green on the three systems, with macOS on arm64: run 51191035846.
- [x] 6.2 Check each scenario of the four specs against its test or its manual result; verify that none is left without evidence

## 7. Findings of the review with fresh context

- [x] 7.1 Keep the content of the project: stop at a shared file that is not UTF-8, at a damaged Guild block, at a second profile and at a declared folder that is not a repository; verify each one with a test that failed before
- [x] 7.2 Report as not ready a repository without Guild or not on this machine, and leave no identity where Git would see it; verify each one with a test that failed before
- [x] 7.3 Never let `npx` download another package, nor lend its programs to a verified command; verify with tests and with the packed file, on the three systems
  - Green on the three systems, with macOS on arm64: run 51264092615.

## Workflow follow-up

- Review the change with fresh context before merging it.
- Archive the change after the merge.
- Publish the package to npm only when the owner decides it.
