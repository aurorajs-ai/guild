# Tasks

Each group is one pull request. A task that depends on the model is checked with real sessions and recorded in
`manual-checks.md`, with the model and the versions: three runs in a row must pass.

## 1. Shared changes

- [x] 1.1 Measure on the three systems the folder without a branch, and in a private GitHub repository the push with `[skip ci]`; verify that `manual-checks.md` holds each result and correct the design if one fails
- [x] 1.2 Add `guild board run`; verify with tests on the three systems, with real Git repositories: a checkout with unfinished work, two tasks at the same time, the same task at the same time, two processes of one machine, no connection, a refused push, Git hooks of the project, and text with spaces, quotes and several lines
- [x] 1.3 Answer in a project with several repositories that the board is not available; verify with a test

## 2. Installation and check

- [x] 2.1 Create the board in `guild init` and ignore the folder of Guild; verify with tests a project without a board, one with a board in another folder and a second run without changes
- [x] 2.2 Check the board and the protection of the main branch in `guild check`; verify with tests each problem, and a machine without `gh`

## 3. State of a task

- [x] 3.1 Add `guild board start`; verify with tests a prepared task, an open question, a finished task, a task of another person with and without `--take`, and a clone without identity
- [x] 3.2 Add `guild board sync`; verify with tests a merged pull request, an open one, one closed without a merge, a task that was started again, and GitHub out of reach
- [x] 3.3 Refresh the board at session start and give its folder and the tasks in progress; verify with tests the content, the time limit and that the 10,000 characters are respected

## 4. Open board

- [x] 4.1 Add `guild board` and its option `--web`; verify with tests on the three systems an edit that is shared, one that meets another version, a new task with a number that was taken and a change of Claude while the board is open
- [x] 4.2 Check in a terminal and in a browser the filters by assignee and by label, an edit, and that a change from outside appears; verify that `manual-checks.md` holds the result
- [x] 4.3 Make `claude-workspace` start `guild board` in a project with Guild, in a pull request of its repository; verify by opening it in the trial project and in one without Guild

## 5. Method

- [x] 5.0 Use the questions of Backlog.md in `guild board start`, and give another number to a repeated decision; verify with tests on the three systems
- [x] 5.1 Record how Claude behaves without the skills in the scenarios of `task-preparation` and `task-lifecycle`; verify that `manual-checks.md` holds each result
- [x] 5.2 Write the `guild-task` skill and its lines in `method.md`, within 80 lines; verify in real sessions each scenario of `task-lifecycle` and of the size of a prepared task
- [x] 5.3 Write the `guild-daily` skill; verify in real sessions each scenario of `task-preparation`, decisions and dependencies included
- [x] 5.4 Add the task to the record and the branch `task/<id>`, and synchronize after a merge; verify in real sessions a change with a task and a minor one without it
- [ ] 5.5 Mark the criteria that the review confirms; verify in real sessions each scenario of that requirement

## 6. Integration

- [x] 6.1 Document the board in `README.md`; verify that each documented command runs as written
- [ ] 6.2 Extend the test with the packed file; verify on the three systems
- [x] 6.3 Follow the whole path in the trial project with GitHub: write down three requests, hold a meeting, start one from another clone, merge it and see it Done
- [x] 6.4 Check each scenario of the specs against its test or its manual result; verify that none is left without evidence

## Workflow follow-up

- Review the whole change with fresh context before the last pull request.
- Archive the change after the merge.
