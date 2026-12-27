# Manual checks

Checks that need GitHub or a real session with a model.

## 1. Shared changes

2026-12-25, macOS, Backlog.md 2.0.5, two clones of a private repository of GitHub whose checks run for each push to
`main`.

| Case | Result |
|---|---|
| Create a task | In `main` in 3.2 seconds, one run |
| Two clones create a task at the same time | `T-2` and `T-3`, both shared |
| Four pushes with `[skip ci]` | No check started |
| The checkouts of both clones | Without changes |

Backlog.md writes `backlog_data_version` in settings that do not have it, also with a command that only reads. The first
command on such a board makes one commit for it.

Not measured on GitHub: a protected main branch. A local remote that refuses the push covers it in the tests.

2026-12-25, macOS, a local remote. A command was interrupted at 17 different moments, from 0.05 to 0.9 seconds; some of
them came when it had already ended. The next command worked each time. Then six commands at the same time
created six tasks, with
different numbers.

## 2. State of a task

2026-12-25, macOS, a clone of the same private repository of GitHub.

| Case | Result |
|---|---|
| `guild board start 1` | In progress in `main`, in 3.4 seconds |
| `guild board sync` with no merged pull request | The task stays in progress, in 1.8 seconds |
| Session start | 2.5 seconds, with the folder of the tasks and T-1 in progress |

Not measured on GitHub yet: a merged pull request that ends a task. The tests cover it with an answer in the same
format that `gh` gave for this repository.

## 3. Open board

2026-12-26, macOS, two clones of the same private repository of GitHub. The terminal was a program that reads its
screen, and the browser was Chrome.

| Case | Terminal | Browser |
|---|---|---|
| Assignee and labels of a task | Shown when they fit beside the title; if not, both are hidden | Always shown |
| Filter by assignee | Search `@ana` | Its own filter |
| Filter by label | `F` | Its own filter |
| An edit reaches `main` | Yes, also when the board closes half a second later | Yes, about 3 seconds later |
| A change of another clone appears without opening again | Yes, about 16 seconds later | Yes |
| The window or the server closes just after an edit | Shared; it ends in 2.7 seconds | Shared; it ends in 2.4 seconds |

No edit started a check of GitHub Actions, and the checkout stayed as it was.

A program made random edits in two clones with a local remote during 38 seconds, three times: 75 rounds, 185 tasks at
the end, 124 edits of text and 52 interruptions with `kill -9`. No number was repeated, no task was shared twice and each
text was in the main branch or in the folder of kept versions. The first version of the code failed the same program.
An earlier run found a new title that was taken for a new task, and it has a test now. macOS only.

2026-12-27, macOS, Ghostty, opened by the owner with `claude-workspace` from its pull request: in the trial project it
opened `guild board` with its three tasks, and in a project without Guild it opened the board of that project.

2026-12-27, macOS, Backlog.md 2.1.0, the same private repository: `guild board` opened in a terminal in 2.6 seconds with
the tasks of `main` and closed with `q`. A question and its answer, written with `guild board run`, reached `main`.
