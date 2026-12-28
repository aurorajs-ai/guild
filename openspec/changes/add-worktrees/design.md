# Design

## Context

See `proposal.md` for the motivation. The owner decided on 2026-12-27 that Guild works always in worktrees and follows the
flow of Catalyst as closely as possible, with what each technology needs decided in the setup of the project.

In Catalyst a session runs `git worktree add` from `origin/main`, enters the folder with the tool `EnterWorktree`, runs a
script that links the local files, and installs the dependencies. `pnpm dev` gives the application the ports of the main
checkout plus a number that comes from a hash of the folder.

Measured, with the complete results in `manual-checks.md`:

- A real session created a worktree with `git worktree add`, entered it with `EnterWorktree` and its `path`, wrote a file
  there, and went back with `ExitWorktree` and `keep`. The commands of both moments ran in the right folder.
- `npx --no guild` works on the three systems in a worktree under `.claude/worktrees/` that has no packages: npx looks for
  the program in the folders above. In a worktree outside of the main checkout it fails. The comment of `bootstrap.mjs`
  says the opposite.
- On Windows, Git does not remove a worktree with a path of more than 260 characters. It leaves the folder and forgets the
  worktree, so a second attempt fails too. With `core.longpaths` from the first time it removes it.
- On the three systems, stopping only the process that Guild starts leaves the server of the application working.
- Two real sessions at the same time in one clone mixed their changes, because one changed the branch of the other.
- `git worktree add -b` from `origin/main` leaves the new branch following `origin/main`.
- `git ls-files --others --ignored --exclude-from=.worktreeinclude`, filtered with `git check-ignore`, gives the files to
  copy, also with `ñ` and spaces in the path.
- With a hash between 1 and 99, as in Catalyst, two of five worktrees share their ports in 9.7 % of the cases, and two of
  eight in 25 %. This is a calculation.

From the documentation of Claude Code: `.worktreeinclude` has the syntax of `.gitignore`, and Claude Code copies the files
that match it and that Git ignores to each worktree that it creates itself. `CLAUDE_PROJECT_DIR` keeps the folder where
the session started.

Not measured: `EnterWorktree` on Linux and Windows.

## Goals / Non-Goals

**Goals:**

- Two sessions, and later the dispatcher, use the same command to get a folder that works.
- What depends on a technology is in the profile, never in the code or in the skills of Guild.
- Nobody trusts a preparation that has not run.

**Non-Goals:**

- Forcing the rule with a hook. Catalyst gives an instruction, and real sessions will say whether it is enough here.
- Preparing the worktrees that Claude Code creates by itself, such as those of a subagent. They only receive the files of
  `.worktreeinclude`.

## Decisions

### 1. Create first, enter later

Claude runs `npx --no guild worktree add task/t-12` in the main checkout and then `EnterWorktree` with the folder that it
prints. It is the order of Catalyst: with a name, the tool chooses the branch, and `guild board sync` finds a merged task
by its branch. A `WorktreeCreate` hook would also replace the creation of Claude Code, but it receives a name and not a
branch, and the dispatcher needs a command in any case.

The folder is the branch without `task/`, with `-` in place of each `/`: `.claude/worktrees/t-12`. The branch does not
follow `origin/main`, so that a push without a destination cannot reach it. The values come from the checkout where the
command runs, because during the setup nobody has committed them yet.

In a project with several repositories the command runs once in each one. To enter a worktree of another repository, Claude
Code asks the person to trust it, and a session without a person gets a refusal. Its tools write there with complete
paths, so Claude works like that and does not enter, as today.

### 2. Files are copied, from the list that Claude Code already uses

The list is `.worktreeinclude`, owned by the project. A list in the profile would leave out the worktrees that Claude Code
creates. Catalyst links the files, so a change in one reaches every worktree; Guild creates no symbolic links, because
Windows asks for a permission, so a later change does not arrive. Each run of `guild worktree add` copies what is missing
and never replaces a file. The question whether Git ignores a file is for the worktree, because its branch can be older
than the rule.

### 3. Preparation is one command of the project

`worktree.prepare` is separate from `commands.install`. In some technologies the packages are in a folder of the machine
and a worktree needs nothing; in others it also needs generated code. The setup proposes the install command when that is
enough. The state of the preparation is kept in the folder that Git has for that worktree, so it disappears with it. It
is the command that ended well, so another command in the profile prepares the worktree again. Its output appears only
when it fails.

When it fails, Claude changes no code, because the tests would prove nothing. The exception is the correction of that
failure when a person asks for it. Otherwise nobody could correct a preparation that is broken in the main branch.

### 4. Ports are assigned, not calculated

`ports` is a list of names and numbers, such as `{ name: API_PORT, port: 3000 }`. The names have only capital letters,
digits and underscores, because Windows does not tell small letters from capitals in a variable. Guild adds to all of them the first number from 1 whose
results are free of the ports of the other checkouts, and writes it in the folder that Git has for the worktree, under a
lock. This is a difference with Catalyst: a hash needs no record, but it repeats ports, and with ports that nobody knows
beforehand, such as 3000 and 3001, it can give a worktree the port of the main checkout. Guild does not look whether
another program uses the port: the error of the application is visible.

### 5. The start command says where the ports go

`commands.start` is a text such as `ng serve --port {WEB_PORT}`. Guild replaces each `{NAME}` and also gives it as an
environment variable, because `$NAME` and `%NAME%` are different in each system. `${NAME}` belongs to the shell and Guild
leaves it. A name that is not in `ports` is an error of the profile, but only when the list has an answer, so the
interview asks for the ports first. `guild profile verify` refuses this command, which does not end by itself.

Guild adds `GUILD_WORKTREE`, 0 in the main checkout and the number of decision 4 in a worktree. Catalyst needed it:
cookies ignore the port, so a sign-in in one copy closed the session of the other.

The person can keep starting the application as always in the main checkout, because its ports are the usual ones.

### 6. The trial is the proof, for any technology

`guild worktree try` follows the same code as `add`, then runs `commands.test` and `commands.start`, and waits until each
port accepts a connection, with a time limit. So Guild does not need to know what a framework requires: a file that is
missing or a port that is fixed appears as a step that fails. It stops the whole tree of processes. On macOS and Linux
that is the group of processes, first with `SIGTERM` and then with `SIGKILL`. On Windows it is `taskkill /T /F`, before the
first process ends, because afterwards Windows does not find the others.

The application has three minutes to answer and ten seconds to end by itself. Before the start, Guild looks whether
another program already uses the ports, because its answer would look like the one of the application. An application
without ports passes when it does not end by itself in five seconds. The start is tried also when the tests fail, because
both results help to correct the profile. If the process of Guild is killed, it cannot remove the trial, and the next
trial does it.

`guild start` does not create a group: the application stays in the terminal of the person, and it receives Ctrl-C as
without Guild.

### 7. The study is part of `/guild-setup`

The interview reaches the new values in its order, and then reads `worktrees.md`, beside `SKILL.md`. That file says what to
look for and not in which technologies: what Git ignores and the application reads, where the ports are declared, how one
part knows the address of another, and what is shared between copies, such as a database. Another skill would repeat the
rules of the interview. A person can ask for the study again when the project changes.

If the code fixes an address, the setup offers a task of the board. It does not correct it, because that is a change with
its review.

### 8. The main checkout follows the remote

After each fetch of the main branch, Guild runs `git merge --ff-only` in the main checkout when that branch is there. Git
refuses it when a changed file would be lost, and Guild then leaves it. So `backlog board`, `claude-workspace` and any
program read the current tasks there, as in Catalyst.

Git receives `--no-autostash` and `--no-overwrite-ignore`, because otherwise it could put changes of the person aside or
replace a file that it ignores. The hooks of the project do not run. A version whose board would run a program does not
arrive there, as it does not arrive at the folder of Guild. When the main checkout stays behind, the session receives the
reason, and the command that was running goes on.

`guild board` keeps its own folder. Writing in the main checkout, as the dispatcher of Catalyst does, would mix a change of
the board with what a person has there, and a rebase could stop with a conflict.

### 9. Packages of Guild in a worktree

In a project that is not of JavaScript, `worktree.prepare` does not install Guild. `npx` finds it in the main checkout, and
`bootstrap.mjs` looks there too. A worktree with its own packages uses its own version. Outside of the main checkout
`npx` does not find it, so there `bootstrap.mjs` asks for the packages.

### 10. End of the work

After a merge, Claude uses `ExitWorktree` with `keep` and runs `guild prune --yes` in the main checkout, which already
removes worktrees with their checks. Guild will give `core.longpaths` to Git each time that it removes one.
`ExitWorktree` with `remove` would skip those checks. While a pull request is open, its worktree stays, and a correction
continues there.

## Risks / Trade-offs

- [Each worktree needs time and disk to install its packages] → It is the cost of Catalyst too. The trial says how long the
  preparation takes, so that the team knows it.
- [Long paths on Windows, with packages below `.claude/worktrees/`] → Node reads them, and Git removes them with
  `core.longpaths`. A tool of the project that does not accept them fails in the trial.
- [A tool of the project that reads every folder finds the code of the worktrees] → The trial runs in a worktree, which
  contains no others. The setup looks for it in the main checkout and offers a task.
- [Two repositories of one project with near ports can share one, because each clone assigns its own] → The usual ports
  of a worktree are only free in its clone. A project with several repositories and this problem needs another decision.
- [Two copies share a database, and a migration of one breaks the other] → The setup tells the person. The variable
  `GUILD_WORKTREE` lets a project separate them.
- [Claude forgets the worktree in a minor change] → Real sessions with and without the text of the skills, three runs in a
  row. If they fail, a hook is another decision with the owner.
- [A copied file has credentials] → It stays in the same machine and Git ignores it in the copy too. Guild prints only
  paths.

## Migration Plan

`guild update` replaces the method and the skills. Until `/guild-setup` answers the three values, `guild check` names them
and `guild worktree add` creates the worktree and says that nobody has said how to prepare it. The branches that are open
in a main checkout end as they began.
