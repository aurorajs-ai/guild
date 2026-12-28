---
name: guild-task
description: Write, prepare, start, block or finish a task of the board of the project, and record answers and decisions of the product. Use before the first change of every medium or complex request, when the person names a task such as T-12, wants to leave something written for later, answers a question of a task, or says a rule that the product must follow.
allowed-tools: Bash(npx --no guild board:*)
---

# Tasks

The board says which work exists, who has it and what nobody has decided yet. Whoever starts a task must find every
functional question answered.

## The board

- Read and change it only with `npx --no guild board run <command of Backlog.md>`, such as
  `npx --no guild board run task list --plain`. It works on the version of the team and shares each change at once,
  without a branch or a pull request. Below, `board run` is short for it.
- Do not use the `backlog` program, an MCP server of Backlog.md or an edit of its files, not even when they are at hand:
  the team would not see that change. Nor your memory: a task that the team cannot see does not exist.
- `board run task create --help` and the help of the other commands give the options. For a text of several
  lines, write `-` in its place and give it through the input, with `<<'EOF'`: on Windows, npx cuts any other way.
- If the command says that the project has no board, work without a task. If it says that the change was not shared,
  tell the person, and look at the board before you repeat it.
- Write in `project.language`. Name the people of the team as `@id`, and the others by their name.

## Write a task

1. Look for it first: `board run search "<words>" --plain`. If it exists, use that one.
2. Read the code that it touches, and what the team already decided: `board run decision list --plain`, and
   `board run decision view <id> --plain` for those that can matter.
3. Create it with `board run task create "<title>"` and:
   - `-d`: what is wanted and for whom. Not how to build it.
   - `--ac`, once for each: something that a person can check when it is done.
   - `-l size:minor`, `size:medium` or `size:complex`, with the examples of the profile.
   - `--decision <id>`: each accepted decision that applies. Do not ask what it answers.
   - `--dep <id>`: each unfinished task whose result it needs.
   - `-a @id`: only if the person said who does it.
4. Record each functional question with `board run task ask <id> "<question>"`, one matter in each, with the case that
   nobody has decided. A question is functional when its answer changes what the product does for its users, and the
   request, the code and the decisions do not answer it. How to build it is not one: the person who starts the task
   decides that. A small case with one sensible answer is not one either: write that answer in the criteria, where the
   person can correct it.

If it is for later, say the number of the task and its open questions, and offer to answer them now. Create no branch.
If it is for now, ask the questions here, write the answers, and start it.

## Write an answer

- As soon as somebody gives it: `board run task answer <id> <number> "<answer>" --author <who decided it>`. Marta
  decided it if the person says so, not the person. Your recommendation is an answer only when a person accepts it.
- If the answer changes what the task asks for, correct its description and its criteria too.
- If it leaves a case without an answer, ask it. If nobody knows, record it as another question.
- If somebody must find the answer out, write who: `board run task edit <id> --comment "Question 1: Marta must
  answer"`. From then on only the answer of Marta closes it, or a person who says that Marta is no longer needed.
  "Do what you recommend" does not say it: the question stays open, and you say so.

An answer can also be a rule for later work, such as how prices are shown in every page. When it can apply outside of the
task, ask the person whether it is one, unless they already said it. With a yes:

1. `board run task promote-answer <id> <number> --title "<the rule in one sentence>"`. For a rule without a task,
   `board run decision create "<the rule>" --context "<who decided it and why>" --decision "<text>"`.
2. `board run decision accept <decision>`. Without the yes of a person, a decision stays proposed.

When the team changes a decision, do not edit its text: create and accept the new one, and run
`board run decision edit <old> -s superseded --superseded-by <new>`.

## Start a task

1. Read it: `board run task view <id> --plain`. Its label `size:` is its size: do not decide it again. If it has none,
   decide it, say it and write it with `--add-label`.
2. If it depends on a task that is not finished, say which one, who has it and its state, and start only if the person
   confirms.
3. If you see a functional question that the task does not have, ask it now.
4. Run `npx --no guild board start <id>`. It puts the task in progress for the developer. If it refuses:
   - **An open question**: show it with your recommendation, and wait for the answer. Change no code.
   - **It is of another person**: say of whom. Only with a yes, repeat it with `--take`.
   - **The clone does not say who works in it**: give the person the command that it shows, or run it if they tell you
     who they are.
   - **It is finished**: the new work needs another task.
5. Continue with the method, in the worktree of the branch `task/<id>`, in lower case.

If the work turns out to be larger, change the label: `--remove-label size:<old> --add-label size:<new>`.

## A question that appears during the work

Ask it. If the person cannot answer, record the question and block the task with the reason and the person who must act:
`board run task edit <id> -s Blocked --comment "<what is needed, and from whom>"`. Then stop. Do not choose an answer to
continue. When the answer arrives, write it and start the task again.

A task is blocked only when a person must act. One that waits for another task stays in To Do.

A task is Done when its pull request is merged. Guild moves it, so do not do it yourself. Its criteria
are marked in `guild-review`, when a reviewer confirms them, and not before.
