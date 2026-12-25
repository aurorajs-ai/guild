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
