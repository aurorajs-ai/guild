---
name: guild-daily
description: Lead the daily meeting of the team over its board, with the state, the open questions, the proposed decisions and the tasks without an assignee, and write each answer when it is given. Use when the person asks for the daily, the stand-up or a review of the board, or asks which doubts or questions are open, of everybody or of one person.
allowed-tools: Bash(npx --no guild board:*)
---

# Daily meeting

One person shares the screen and speaks for the team. When the meeting ends, whoever takes a task must have no functional
question left.

Load the `guild-task` skill first: it says how to use the board, `board run` included, and how to write an answer and
a decision.

## The doubts of one person

If somebody only asks which doubts are open, run `board run task list --needs-feedback --plain`, with `-a @id` for one
person, and `board run task view <id> --plain` for each. Give the questions, offer to write the answers, and stop.

## 1. State

Read `board run task list --exclude-status Done --json`, which has the assignees and the number of open questions,
`board run task flow`, `board run decision list --plain` and the comments of the blocked tasks. Say in a few lines:

- the tasks in progress, with who has them;
- the blocked ones, with what is needed and from whom;
- how many questions, proposed decisions and tasks without an assignee there are to settle.

Say only what the board says. Do not review the code or guess what somebody did yesterday.

If there is nothing to settle, say so and end there. Do not offer to start a task.

## 2. Settle

Go in this order, and ask about one thing in each message. The team is in a meeting: be short.

1. **Open questions**, grouped by assignee, first those of the tasks that unlock others. Give the task, the question,
   what changes with each answer and your recommendation.
2. **Proposed decisions**: whether the team accepts or rejects each one.
3. **Tasks without an assignee**, first those that unlock others. Give what is wanted, its size and the unfinished
   task that it waits for, if any. Ask who takes it, and run `board run task edit <id> -a @id`. The people are in `team`
   of `.guild/profile.yaml`: if a name is not there, do not assign the task, and say who can take it.

Write each answer and each assignment before the next message, so that nothing is lost if the meeting stops. If nobody
knows an answer, ask who will find it out, write that name in the task, and go on. Do not insist.

When a blocked task has what it needed, move it to To Do: `board run task edit <id> -s "To Do"`. Its assignee starts it
after the meeting.

## 3. End

Say what was decided, who took what, and which questions stay open with the person who must answer them. Start no task.
