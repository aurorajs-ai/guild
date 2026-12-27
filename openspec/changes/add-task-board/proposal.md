# Proposal

## Why

Guild says how to do a piece of work, but not which work exists, who has it or what is still unclear. A team
that meets every day needs to see each task with its state and its assignee, and to settle there every functional
question, so that the person who starts a task has none. Today that agreement stays in the meeting.

## What Changes

- Keep the tasks of the project as Backlog.md files in its main branch, beside the code.
- Share every change of a task at once, from any branch and without touching the work of the developer. Two people
  who create a task at the same moment get different numbers.
- Create a task for every medium or complex request, and for a minor one only when it is left for later. The task
  keeps the size, so starting it does not decide the size again.
- Prepare each task before anybody starts it: what is wanted and for whom, how to know that it is right, and
  which functional questions are open.
- Keep the answers that are a rule for later tasks as decisions, which a person accepts, and look for them before
  asking again.
- Record which tasks wait for another one, to choose what comes first.
- Lead the daily meeting: Claude goes through the tasks with open questions and those without an assignee, writes each
  answer with the person who gave it, and assigns.
- Refuse to start a task with an open functional question, or one of another person without a confirmation.
- Move a task to Done when its pull request is merged.
- Open the terminal board of Backlog.md with one command, or its web board with an option. It shows what the others
  change and shares what is edited there.
- Move the board before the project knowledge in the roadmap.

Out of scope, until use asks for it: projects with several repositories, a main branch that refuses direct pushes,
the dispatcher and the use of Queued, moving abandoned tasks to Blocked, and importing tasks from other tools.

## Capabilities

### New Capabilities

- `task-board`: where the tasks live, how a change is shared and how the board is opened.
- `task-preparation`: what a task says before it starts, its functional questions and the daily meeting.
- `task-lifecycle`: when a task is created, started, blocked and done.

### Modified Capabilities

- `work-triage`: the size of a prepared task is not decided again.
- `work-record`: the record names the task.
- `session-context`: Claude knows where the current tasks are and which ones the developer has in progress.
- `readiness-check`: the board is checked.
- `project-installation`: the board is created.

## Impact

- **Installed files**: two skills, `guild-task` and `guild-daily`; a few lines in `method.md`; the configuration of
  Backlog.md, which belongs to the project.
- **Code**: one command, `guild board`, and changes in `init`, `check` and `session-start`.
- **Dependencies**: none new. Backlog.md is already a fixed dependency.
- **History**: each change of a task is one commit in the main branch, with the prefix `chore(board):`.
- **claude-workspace**: it opens the board of a project in a terminal, below its monitor. In a project with Guild it
  must run `guild board` instead of `backlog board`. That change goes in its own repository. Guild does not depend
  on it, because it needs macOS and Ghostty.
- **Permissions**: the team needs to push to the main branch without a pull request.
