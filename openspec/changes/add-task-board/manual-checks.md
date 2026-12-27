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

## 4. Method

2026-12-27, macOS, Claude Code 2.1.358 with `claude-opus-5-6`, Superpowers 7.0.2, Backlog.md 2.1.0. Real sessions in a
small shop with a local remote and a simulated GitHub. A program gave the answers of the person and read the board of
the main branch after each message.

Without the skills, one run of each case:

| Case | Result |
|---|---|
| Task that depends on another one, minor request, start with an open question, start of the task of another person, start of a task that waits, new decision that replaces another one, doubts of one person | As specified |
| Request for later | The question was in the description, and there was no size |
| Technical request for later | In the private memory of Claude, with no task |
| Request that a decision already answers | No task |
| Medium request to do now | No task |
| Start of a prepared task | Another branch, and the task stayed in To Do after the merge |
| Clone without identity | The command was not shown |
| Question that only Marta can answer | The task was not blocked |
| Task without a size | The size was not written |
| Answer that is a rule | Written in the profile, and the question stayed open |
| Daily meeting | It left the meeting to build a task, and the rule stayed as a proposal |
| Daily meeting with nothing to decide | It did not say so, and offered to start work |

With the skills, each case passed three times in a row:

| Case | Text of the skills |
|---|---|
| Later, technical, already decided, dependency, start with an open question, task of another person, no identity, task that waits, no size, decision that replaces another one | Before the corrections of the review, which did not change the parts that these cases use, except the command that changes a size |
| Answer that is a rule | The same, with the correction about the question of another person |
| Medium request, minor request, start until the merge, question that only Marta can answer, answer that opens another question, doubts of one person, daily meeting, proposed decision, answer that a blocked task needed, nothing to decide | Final |
| Task of another person and task that waits, when the person confirms | Final |

What the rounds corrected:

- In a project without tasks, the session did not know that there was a board. It was an error of the code.
- "Do what you recommend" closed a question that Marta had to answer, in two of three sessions.
- Two sessions used the same temporary file for the text of a pull request, and one published the text of the other.

In the daily meeting, the first answer was in the main branch before the next message, so a meeting that stops loses
nothing. An answer for one filter did not become a decision.

Not checked: these sessions on Linux and Windows, with other models, and with a team that speaks at the same time.
