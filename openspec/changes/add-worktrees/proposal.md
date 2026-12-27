# Proposal

## Why

Several agents can only work at the same time when each one has its own copy of the files. Guild asks today for a branch
in the main checkout, so two sessions of one clone cannot work at the same time, and the dispatcher would have nothing
to stand on. Aurora Catalyst works always in worktrees and it is what makes its flow possible, so Guild adopts that flow.
The preparation of a worktree is fixed in Catalyst because its technology is fixed. In Guild each project says its own.

## What Changes

- **BREAKING** for the method: every change to versioned files, of any size, goes in a Git worktree under
  `.claude/worktrees/`, created from the remote main branch, without asking. The main checkout stays in the main branch.
- `guild worktree add <branch>` creates the worktree, copies the local files that Git ignores and that the project
  needs, prepares it with the command of the project and gives it its own ports.
- `guild worktree try` proves all that in a temporary worktree: it prepares it, runs the tests, starts the application
  with its ports, and removes it.
- `guild start` starts the application of the checkout where it runs, with the ports of that checkout.
- The profile has three new values for each repository: how a worktree is prepared, how the application starts, and
  which ports it uses. The files to copy are in `.worktreeinclude`, a file that Claude Code already reads.
- `/guild-setup` studies the project, whatever its technology, proposes those values and that file, and proves them.
- Guild keeps the main checkout up to date with the remote main branch, so the tasks are there as in Catalyst.
- The roadmap changes: the dispatcher comes next, before the knowledge of the project.

What stays out: the dispatcher; a database for each worktree; changing the code of a project whose ports are fixed in it,
which `/guild-setup` only reports and offers as a task; and an application that is not started with one command.

## Capabilities

### New Capabilities

- `worktrees`: where each change is made, how its folder is created, prepared, given ports, started and proven, and how
  the main checkout stays current.

### Modified Capabilities

- `project-profile`: three new mandatory values for each repository.
- `guided-setup`: the setup studies how a worktree of the project is prepared, and proves it.
- `work-triage`: the branch of a request lives in its own worktree.
- `work-merge`: the session leaves the worktree before the cleanup.
- `session-context`: a session in a worktree works with the packages of the main checkout, and Claude receives the new
  commands.
- `project-installation`: Git ignores the folder of the worktrees.

## Impact

- New code for the three commands; changes in the profile, `prune`, the session start and `.guild/bootstrap.mjs`.
- `method.md`, `guild-setup`, `guild-task`, `guild-spec`, `guild-review` and `guild-pull-request`.
- A project that already uses Guild has three values without an answer after the update: it is not ready until
  `/guild-setup` runs again.
- `guild board` does not change for the person. It keeps its own folder.
- No new dependency.
