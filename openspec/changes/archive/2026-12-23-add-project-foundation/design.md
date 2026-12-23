# Design

## Context

See `proposal.md` for the motivation and `docs/vision.md` for the product decisions. The repository has
no code yet. Facts measured on 2026-12-22 that shape this design:

- Claude Code 2.1.355, opened in a repository nested in another one, reads the parent `CLAUDE.md` but
  not the parent skills or hooks.
- Backlog.md 2.0.5 publishes binaries for macOS, Linux and Windows. It has no `engines` field.
- OpenSpec 2.4.2 needs Node 22.20 or later.
- `claude plugin list --json` returns `id`, `version`, `scope`, `enabled` and `projectPath`. One plugin
  can appear several times with different versions and scopes.

## Goals / Non-Goals

**Goals:**

- One code path for one repository and for several.
- Every rule that can be tested lives in the package; the skill only holds the conversation.
- The board and dispatcher changes can reuse the profile and the readiness result without changes.

**Non-Goals:**

- Publishing the package, or blocking the start of a task.
- Support for hosts other than GitHub. The profile accepts only `github`.
- Migration of existing Catalyst projects.

## Decisions

### 1. File layout and ownership

| Path | Where | Owner |
|---|---|---|
| `.guild/method.md`, `.guild/bootstrap.mjs`, `.guild/status-line.mjs`, `.guild/manifest.json` | every repository | Guild |
| `.claude/skills/guild-*` | every repository | Guild |
| `.guild/profile.yaml` | coordination repository, or the only one | project |
| `.guild/link.yaml` | each code repository when there are several | project, written by `init` |
| `.guild/local.yaml` | every clone, ignored by Git | developer |
| `.claude/settings.json`, `package.json`, `.gitignore`, `CLAUDE.md` | every repository | shared by entry |

`manifest.json` lists the Guild files of the installed version, so `update` knows what to remove. In
shared files Guild owns recognizable entries only: the hook whose command runs `.guild/bootstrap.mjs`,
the status line whose command runs `.guild/status-line.mjs`,
the `@aurorajs.dev/guild` dependency, a marked block in `.gitignore` and the line `@.guild/method.md`
in `CLAUDE.md`.

The JSON files are edited in place with `jsonc-parser`, so the rest of the text keeps its format; only the
entry beside a new hook can be formatted again. A Guild dependency that points to a file or an address is
kept, because it is how a project tries Guild before it is published.

The commands calculate every change in every repository before they write the first one. A file that
Guild cannot read stops the command and leaves the project as it was. `update` ignores a path of the
manifest that is outside of the Guild files, so a wrong manifest cannot remove project files.
A link that leads outside of the project also stops the command; one that stays inside is followed.
The command stops as well when a file is not UTF-8, because writing it again would lose characters, and when
the block of `.gitignore` does not have exactly one beginning and one end, because nobody can say which
rules belong to the project.

Alternative: a three-way merge like `catalyst upgrade`. Rejected, because it exists to reconcile files
with two owners, and here there are none.

### 2. One model for repositories

The profile holds a list of repositories. A single repository is an entry with path `.`. To find the
project, a command looks for `.guild/profile.yaml` in the repository root; otherwise it follows the
relative path in `.guild/link.yaml`. A missing coordination clone is an error that names the expected
path. The path in `link.yaml` starts at the main checkout of the repository, not at the current worktree,
because a worktree can be in any folder.

A declared path that has files and no Git repository of its own stops `init` and `update`: it would hide the
code of a monorepo from Git. An empty folder counts as not cloned. A code repository with its own profile
also stops them, and a repository with both `profile.yaml` and `link.yaml` is an error for every command.

Alternative: a "monorepo" and a "multi-repository" mode. Rejected, because every later feature would
need two implementations.

### 3. Profile format

```yaml
schema: 1
project: { name: shop, language: es, lead: ana, purpose: "...", users: "...", terms: [] }
team:
  - { id: ana, name: Ana, github: ana-dev }
host: github
repos:
  - id: back
    path: ./back
    branch: main
    owner: ana
    commands:
      install: { run: npm ci, verified: 2027-01-08 }
      build: { notApplicable: "Interpreted service" }
architecture: { summary: "...", needsApproval: ["new module"] }
triage: { minor: "...", medium: "...", complex: "..." }
security: { surface: ["authentication"] }
pending:
  - { key: repos.back.commands.test, owner: ana }
```

One declarative schema defines each value: key, type, mandatory or optional, meaning and scope (project
or repository). Validation, the missing-data report and the order of the interview all derive from it.
Writes keep the comments and the order of the file.

An empty list is an answer: it says that there are none. `team` and `repos` are the exception, because
a project has at least one of each. The commands of a repository are `install`, `build`, `test` and
`format`. A write keeps comments and order, but it normalizes the spaces inside `[ ]` and `{ }`.

The answers file of `guild init` has the format of the profile, so there is no second format. In an
installed project its values only fill what has no answer.

### 4. Bootstrap file for hooks

The hook entry starts Node without a shell, so quoting, Git Bash and PowerShell do not matter:

```json
{
  "type": "command",
  "command": "node",
  "args": ["${CLAUDE_PROJECT_DIR}/.guild/bootstrap.mjs", "session-start"]
}
```

The `args` form needs Claude Code 2.1.139 or later. An older version may not run the hook at
all, so `guild check` also verifies it. The program answers with one JSON object:
`systemMessage` is shown to the developer and `hookSpecificOutput.additionalContext` reaches Claude.
Inside a worktree `CLAUDE_PROJECT_DIR` can name another checkout, so the program takes the current
directory from its input.

Proven in real sessions with a space in the path: macOS with Claude Code 2.1.355 and 2.1.356, and native
Windows and Linux with 2.1.356. The workflow repeats the proof with `npm run test:packed`,
which needs no credentials because Claude Code runs the hook before it asks for a login.

`bootstrap.mjs` is versioned and has no dependencies. If the package is in `node_modules` of the current
checkout, it runs `guild session-start` and turns its text into the answer of the hook. It ignores the
packages of a parent folder, because the commands of a nested clone or a worktree do not use them. Without the
package it prints that Guild is not installed and the install command, chosen from the lockfile
present.

Alternative: run `npx guild` directly. Rejected: right after a clone, or in a new worktree, the package
does not exist, and that is precisely the case that must be explained.

The hook always exits with zero. It informs; it does not stop the session.

Every command that Guild shows or that the skill runs starts with `npx --no guild`. The binary is `guild` and
the package is `@aurorajs.dev/guild`, so without the packages plain `npx guild` looks for another package with
that name. Measured with npm 11.20.0 and a local registry: without a terminal it installs and runs it without
asking, and with `--no` it refuses.

### 5. The skill changes the profile only through commands

`/guild-setup` uses `guild profile next`, `set`, `pending`, `skip` and `verify`. The command validates and
writes; the skill reads the project, explains and asks. Resuming needs no extra state, because `next`
returns the first missing value.

Alternative: let the skill edit the YAML. Rejected, because its behavior could not be tested and an
invalid profile would be found later.

`next` skips the values that already have a recorded person and returns them in `pending`, so an interview
in which nobody knows an answer still ends. The skill asks once more for those of the current developer.

Answers are words and not JSON, because quotes inside an argument do not survive every shell: a list is one
argument for each item, `--none` is the empty list, and a term is `term=meaning`. The team and the list of
repositories change with `guild init`.

`verify` receives the proposed command and records it only if it starts, so a command that does not exist is
never an answer. "Cannot start" means that the shell does not find it or cannot run it: exit codes 127 and
126 on POSIX; on Windows 9009, or 1 with the message of `cmd.exe`, which in every language starts with the
name in quotes. Any other exit code proves that the command exists. The command does not receive the
`node_modules/.bin` folders and the options that `npx` gives to Guild, because a developer who runs it later
does not have them. Two limits follow:

- `npm run missing` starts and fails, because npm exists. The skill reads the output to detect it.
- On Windows a wrong path, such as `.\missing\tool`, ends with 1 and another message, and it counts as started.

### 6. Running other programs on Windows

Backlog.md and OpenSpec are started with the current Node executable and the `bin` file resolved from
their package, never through the `.cmd` files that npm creates. Commands of the profile run through the
shell of the system, because the project wrote them for it.

### 7. Superpowers

The minimum version is a constant of the package. When several installations apply to the repository,
the check accepts the project if any enabled one reaches the minimum. An installation with `projectPath`
applies only to that checkout and to the worktrees of its repository. If the `claude` command is not in
the path, the report says that Superpowers could not be checked; it does not say that it is missing.

### 8. Technology of the package

TypeScript compiled to ES modules, Node 22.20 or later, Vitest, and the `yaml`, `jsonc-parser` and
`@clack/prompts` libraries. Arguments use `parseArgs` of Node. Tests create real temporary Git repositories.

### 9. Status line

The program is a port to Node of the Catalyst status line, without dependencies, so it works before the
packages are installed. The entry is `node .guild/status-line.mjs`: a status line has no `args` form, and a
relative path needs no variable that Bash and PowerShell would expand differently.

Claude Code accepts one status line. Guild writes its entry only when the project settings have none, or
have the one of Guild.

### 10. Meaning of ready

A repository is ready when no required tool has a problem and neither the project nor the repository has a
missing mandatory value. A tool that could not be checked is a problem, because nobody can say that it
works. A clone with another version of Guild is a problem of that repository only. So is a repository that is
not on this machine or does not have the files of Guild: nobody can work there with the method. The clones
are looked for in the main checkout, because a worktree of the coordination repository does not hold them.

The identity of the developer does not change the result: it says who works in the clone, not whether the
project can work. `guild identity <id>` records it in `.guild/local.yaml` of every clone of the project on
the machine, except in one without the files of Guild, where Git would not ignore it. It is read from the
main checkout, because Git does not copy an ignored file to a worktree.

## Risks / Trade-offs

- [The project settings win over the personal ones, so the Guild status line hides the one that a
  developer has in the user settings] → The developer can set another in `.claude/settings.local.json`.
- [Guild files are repeated in each repository] → They are generated, `update` writes all of them and
  `check` reports different versions.
- [A code repository depends on the relative position of the coordination clone] → The error names the
  expected path. Another layout can be declared in `.guild/link.yaml`.
- [`claude plugin list --json` can change] → It is read in one module, with a test on a recorded
  output; an unknown format is reported as "could not be checked".
- [Hooks may expand variables differently on Windows] → The first task group proves the hook on native
  Windows before anything is built on it.
- [The interview depends on a model] → The rules are in tested commands; the conversation is checked by
  hand in the scenarios of the last task group.
