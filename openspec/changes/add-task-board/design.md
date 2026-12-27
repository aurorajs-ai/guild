# Design

## Context

See `proposal.md` for the motivation. The owner chose the main branch for the tasks, over a branch of their own, so
that an agent finds them without instructions. None of the projects that will use Guild protects its main branch,
and all of them start with one repository.

Measured on macOS with Backlog.md 2.0.5, local remotes and two clones of a project:

- Two clones that create a task without sharing get the same number. Git joins both files without a conflict, and
  then the list of Backlog.md ends with an error and that number cannot be read or edited.
- Backlog.md fetches before it gives a number, so a task that was already pushed is never repeated.
- `backlog doctor --fix` can change the number of the task that was already shared, instead of the new one.
- Real sessions found a decision written in a finished task: 2 of 2 with the tasks in the main branch, and 1 of 2 with
  the tasks in another branch and no instruction.
- A prototype of decision 1 created and edited tasks in `main` while the main checkout was on a task branch with
  uncommitted changes, which stayed as they were. With a push of another clone in the middle, the second attempt
  gave the next free number.

- With the terminal board open in that folder, a task that another clone shared appeared less than a second after the
  folder was refreshed.

Not measured: GitHub, Windows and Linux, and an edit made in the terminal or web board.

## Goals / Non-Goals

**Goals:**

- What the team agrees is visible to everybody a moment later.
- A change of the board never touches the branch or the files that a developer is working on.
- No agreed text is lost when two people write.

**Non-Goals:**

- Working without a connection. A change that cannot be shared is not made.
- Replacing Backlog.md. Its commands, its format and its web board are used as they are.

## Decisions

### 1. A folder of Guild that always has the main branch

`.guild/board/` is a Git worktree without a branch, at the last commit of the remote main branch. Guild creates it when
it is first needed, and Git ignores it. Every reading and writing of the board happens there. It has only the files of
the board: with a copy of the code, the tests and the linters of the project would also run on it.

The method works in a branch of the main checkout, so that checkout is rarely on the main branch. Writing there, as
Catalyst does, would stop the board most of the day or would mix it with unfinished work.

The other checkouts also have the task files, as they were when their branch was created. They serve to find past
decisions. The current state is always in `.guild/board/`, and nobody edits the copies, so a task branch never
carries a change of the board and its merge has no conflict there.

### 2. One change is one operation: refresh, run, share

`guild board run <arguments>` runs the fixed Backlog.md with those arguments:

1. Take the lock of the folder, so that two sessions of one machine do not mix.
2. Share what an open board left there, then move to the last commit of the remote.
3. Run Backlog.md.
4. Commit only the files of the board and push to the main branch.
5. If the push is refused because the remote moved, discard this commit, refresh and run the command again, three
   times at most.

Running it again is what gives a new number to a new task, and nobody has seen the first one. When the refresh of
step 5 brings another version of a task that the command edits, Guild does not run it again: a text that replaces
another could delete an answer. It prints that the task changed, and Claude reads it and decides.

There is one remaining risk: Claude can read a task, another person can change it, and Claude can replace the text
minutes later. In a meeting one person writes, so it is accepted until somebody meets it.

The folder belongs to Guild while a command runs, and a file says so. If the process is killed, the next command finds that
file and creates the folder again, so nobody repairs it by hand. What was left there is kept in another place, because it
can be of a person. Without that file, a change or a commit that somebody
left in the folder stops the command.

If the connection ends during the push, Guild cannot know whether the change was shared. It says that, because a
second attempt could create the task twice.

The commit and the push skip the Git hooks of the project and the signature, because only task files change and a
program that signs can ask the person at any moment. They carry `[skip ci]`, so
that GitHub Actions does not run for them.

### 3. The board is edited through commands, never as files

Claude reads the files directly and writes with `guild board run`. The command keeps the format of Backlog.md and always
shares.

### 4. What a task contains

| Data | Where |
|---|---|
| What is wanted, for whom and what was agreed | Description |
| How to know that it is right | Acceptance criteria, marked when a reviewer confirms them |
| Functional questions | The questions of Backlog.md, each one with its answer |
| Rules agreed before | Links to decisions of Backlog.md |
| Tasks that must end first | Dependencies |
| Size | Label `size:minor`, `size:medium` or `size:complex` |
| Assignee | `@id`, with the identifiers of `team` in the profile |
| Why it is blocked | A comment |
| Pull request | A reference |

Backlog.md 2.1 numbers the questions, keeps who asked and who answered with the date, shows the open ones first in both
boards and gives their number to a program. A label and a section of the description, the first design, would repeat it
by hand. Labels are in English, because a program can read them; the text is in the language of the project.

Only functional questions block: those whose answer changes what the product does for its users. The technical ones
belong to the person who builds the task.

### 5. Starting is a command

`guild board start <task>` checks and changes in one operation: it refuses a task with an open question, a
finished one, and one of another person unless `--take` is given. Then it sets In Progress and the assignee. This
is the only rule that a program enforces, because it needs no judgment. Backlog.md starts a task with open questions, and
its lists call it ready.

A task that depends on an unfinished one is different: a person can have a reason to start it, such as a pull request
that only waits for its merge. Claude says what it waits for and asks.

### 6. How a merge is detected

The branch of a task is `task/<id>`, such as `task/t-12`. `guild board sync` asks GitHub for the merged pull requests
of the branches of the tasks in progress. A merge counts only if it is later than the last start of the task, whose
date Backlog.md keeps, so a task that somebody starts again is not closed by its old pull request.

It runs when a session starts and after a merge that Claude does. At the start of a session it has a time limit: if
GitHub does not answer, the session continues and says that the board may be old. The limit is for the whole
operation, not for each step.

Only a pull request from a branch of the repository counts: anybody can give the name of a task to a branch of a fork.

### 7. An open board stays current and shares

`guild board` opens the terminal board of the fixed Backlog.md, and `guild board --web` the web one. The terminal is
the default because the owner works with it, through `claude-workspace`: that program only has to start `guild board`
in its lower pane, and it receives the right tasks and the fixed version instead of a global one.

The board opens in its own folder, `.guild/open-board/`, with only the files of the board. The commands leave
`.guild/board/` as the remote is, so in one shared folder they could delete what a person has just edited. With two
folders, an open board and the commands of the same machine meet in the main branch, like two clones.

Every 2 seconds Guild looks for edits in that folder and for changes of the commands of this machine, and every 20 for
changes of the others. It puts the edits on the last version of the remote, one task at a time, and shares them. What
cannot be shared stays in the folder, and is shared when there is a connection or when the board opens again.

An edit made in a board cannot be run again, so if it meets another version of the same task, Guild keeps the
version of the team, saves the other one inside `.git` and says where it is. If a new task has a number that was just
taken, Guild changes the number of the one that was not shared.

Guild records which files the folder received. Only one of those can count as removed, so files that never arrived
are never removed from the main branch. It also records what it is going to share before it does, so after an
interruption it does not share a new task twice. A folder of unknown origin is put aside, never deleted.

### 8. The meeting is a skill

`guild-daily` leads the order of the meeting: tasks in progress and blocked, open questions grouped by assignee and
proposed decisions, tasks without an assignee. Those that unlock others go first. One person shares the screen and speaks for the team. Each answer is written when it is given,
so an interrupted meeting loses nothing. `guild-task` prepares, starts and blocks a task outside the meeting.

`method.md` stays within its 80 lines and only says when to use each skill.

### 9. Existing boards

`guild init` creates the configuration when the project has no board. An existing one keeps its folder, its prefix and
its tasks. `guild check` reports the statuses that are missing and does not change them.
It reads them from the main branch of the remote, as the last fetch left it, because the tasks are there. The checkout
counts only when the clone does not know that branch.

`guild check` also reports a board that reads the tasks of other branches, which is the default of Backlog.md: an old copy
of a task would replace the shared one, and Backlog.md would refuse to edit it.

### 10. What the team agrees for more than one task

An answer is about its task. When it is also a rule for later tasks, it becomes a decision of Backlog.md, which keeps
the question where it was born. Claude proposes it, and only a person accepts it. Before Claude asks a functional
question, it looks for an accepted decision that answers it, and links it to the task. A decision that stops being true
is replaced by another one, so the reason of the earlier work stays.

A decision is what the team agreed before the code and why. The rules that the code already follows are the business
rules of the next change of the roadmap, and a decision can be the origin of one.

Backlog.md does not put the number in the name of the file of a decision. Two people with an open board can then
share the same number in two files, and Backlog.md refuses to read or accept either. Guild looks at the number inside the
file, and gives another one to the decision that was not shared.

The documents of Backlog.md, its workspaces of several repositories and its export to a site are not used: nobody has
needed them yet.

### 11. No program from the board

Backlog.md can run a program when the status of a task changes. Its text comes from the settings or from the task
file, and Guild brings both from the remote without a review, also when a session starts. Guild refuses a version of the
board that has one and names the file. It also refuses what it cannot check: a link in place of
a file, a Git repository inside the board, a text in UTF-16, and an encoding or a filter of Git that would write another text. It reads every text of the
board before each command, which takes 0.13 s with 1,000 tasks. A team that needs that feature cannot use the board of
Guild; nobody has asked for it yet.

The settings can also have an editor, which the open board runs when a person presses `e` and has no `EDITOR`. Many
teams have that value, so Guild does not refuse it: it always gives Backlog.md the editor of the person, or `vi`, or
`notepad` on Windows. For the same reason the web board only listens on the computer of the person.

### 12. Texts of several lines

On Windows, npx uses `cmd.exe`, which cuts a command at its first line break. Backlog.md received half of the text and
none of the later options, and the command ended well. `guild board run` takes the text of an option with `-` from the
input, which npx does not change. The help and the skill say so, because Guild cannot know that a text was cut.

## Risks / Trade-offs

- **The main branch becomes protected** → the push is refused, nothing is written and the message says what is
  needed. `guild check` reads from GitHub whether the branch is protected.
- **More commits in the main branch** → they have a fixed prefix, so the history can be filtered.
- **Services other than GitHub Actions that react to a push** → each project configures them. `guild init` says so.
- **Old copies in the checkouts** → the context of the session and the skills name the current folder.
- **Too many decisions** → each one is read before a question, so Claude proposes only what later tasks need.
- **Claude decides which questions are functional** → checked with real sessions; the person can add or remove one.
