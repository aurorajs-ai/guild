# Study of the worktrees

In Guild each change has its own folder: a worktree of Git, below `.claude/worktrees/`. Several people and agents build,
test and start the application at the same time, each one in its folder. A new worktree has only the files that Git
keeps. Find out what this repository needs so that a worktree works, and so that two copies of the application run
together.

Do not suppose it from the technology: another project with the same one can be different. Each conclusion comes from a
file, and you name it.

## 1. Study

Read the repository before you ask. Never open a file that Git ignores: it can hold credentials, and its path is enough.
Search with `git grep`, which reads only the files of Git, and list the others with
`git status --ignored --short`.

1. **What a new folder lacks**: packages, generated code, compiled parts. Say which command creates each one, and which
   ones the technology keeps in a folder of the machine, so that nothing is missing.
2. **Local files**: configuration, keys or certificates that Git ignores and that the application or its tests read. The
   code, the instructions for contributors and the example files name them.
3. **Ports**: each one that the application opens during development, where it is written, and how it receives another
   one: an argument, a variable or a file. A database or another program that every copy shares is not one of them.
4. **Addresses**: how one part finds the other, such as a proxy, a variable or a constant; and where a port is written
   besides, such as the origins that a service accepts or the address where a sign-in returns.
5. **What the copies share**: a database, a queue, a folder outside of the repository.
6. **Tools that read every folder** from the root, such as the tests or the format. In the main checkout they would find
   the code of the worktrees.

## 2. Propose

Ask for one value at a time, as in the loop, each one with its file.

- **`worktree.prepare`**: the command that creates everything of point 1. Often it is the one that installs the
  dependencies. If a worktree lacks nothing, skip it with that reason. Record it with `npx --no guild profile set`,
  without running it here: the trial proves it in a worktree, which is where it matters.
- **Local files**: show the paths of point 2 and ask whether to write them in `.worktreeinclude`, in the root of the
  repository, one in each line, with the syntax of `.gitignore`. Guild copies them to each new worktree. If a file is
  missing in this machine, say it. If there are none, do not write the file and do not ask.
- **`ports`**: one name and one number for each port of point 3, such as `"API_PORT=3000"`. If the application already
  reads a variable, use its name. The numbers are those of the main checkout; Guild adds the same number to all of them
  in each worktree. Without ports, record `--none`.
- **`commands.start`**: the command that starts the whole application. `{API_PORT}` in it becomes the number of that
  port. Each port is also a variable of the environment with its name, so a program that reads it needs no argument.
  Say how each part receives the port of the other. A library has none: skip it with that reason.

Say what the copies share, and that a migration in one affects the others. `GUILD_WORKTREE` has the number of each copy,
0 in the main checkout, for a project that wants to separate them, for example the cookies of its sign-in, which
browsers share between the ports of one machine.

## 3. What the code does not allow

Sometimes no command can give another port, because the code fixes it: a constant, or a web part that always calls the
service in the same place. Do not change that code in the setup. Record the values that work in the main checkout, name
the file and the line, explain that two copies cannot run at the same time until it is corrected, and offer to write it
as a task with the `guild-task` skill. If the board does not work yet, say it again at the end, so that nobody forgets
it. Do the same with a tool of point 6, and with an application that needs several commands and has none that starts
them all.

## 4. Prove it

When the three values of the repository have an answer, ask for permission to run `npx --no guild worktree try` in its
folder. Say that it creates a temporary worktree from the last version of the remote, prepares it, runs the tests,
starts the application, waits for its ports, and removes everything; that it can take several minutes; and what it
touches of point 5. It uses the profile and `.worktreeinclude` of this folder, so they need no commit before. The yes
covers the repetitions after a correction. Run it in the background, or with the longest time limit that you have.

If a step fails, read its output, find the cause and correct the value with the person:

- **The preparation or the tests**: a command is missing in `worktree.prepare`, or a file in `.worktreeinclude`.
- **The application ended**: often a local file of point 2 that nobody named.
- **A port did not answer**: the application did not receive it. Look at how the command gives it, and at section 3.
- **The remote could not be read**, or the correction is not in it yet: say what the person must do first.

Everything can pass although an address is fixed, because the trial does not use the application. Say that several
worktrees can work at the same time only when the trial passed and you found nothing for section 3.

If the person does not want the trial, the values stay recorded. Say that nobody has proved them.
