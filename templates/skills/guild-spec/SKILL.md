---
name: guild-spec
description: Write the specification of a change with OpenSpec, get it approved, build it and archive it. Use for every complex change before its code, for a medium change when the person chose a specification, and to continue a change that is in openspec/changes.
allowed-tools: Bash(npx --no guild openspec:*)
---

# Specification of a change

Agree on a change in writing before it is built. The person approves the specification, and only then you write
code.

## Rules

- Do not change code or tests until a person approves the specification in the conversation. The request, an
  earlier "do what you recommend" and the opinion of another agent do not approve a text that nobody has read.
- Run OpenSpec only with `npx --no guild openspec`, from the root of the repository whose code changes. Its
  instructions name the program as `openspec`: put `npx --no guild` before it. If npx says that packages are
  missing, say that they must be installed first and stop.
- Never set up OpenSpec or update its files. They are not needed, and they can write in the personal folder.
- Write in `project.language`. Keep in English what OpenSpec reads: its headings, `SHALL`, `MUST`, `WHEN` and
  `THEN`.
- The specification goes in the branch and in the pull request of the change.

## 1. Settle what is open

Read the code that the change touches and the specifications that exist: `npx --no guild openspec list --specs`.
If a question would change what is built, ask it before you write: one at a time, with your recommendation.
Settle the rest yourself, and put it in the specification as your decision.

## 2. Write

1. In the branch of the change, run `npx --no guild openspec new change <name>`, with a short name in lower case
   and hyphens, such as `cancel-order`.
2. Run `npx --no guild openspec status --change <name> --json`. For each artifact that is ready, run
   `npx --no guild openspec instructions <artifact> --change <name>` and follow it. Repeat until the tasks exist.
3. Keep it as long as the change needs. Each scenario must be something that a test or a person can check.
4. Order the tasks so that each one ends with its verification. A task that changes behavior begins with its
   test. Include only verifications that you can do here. One that needs a person, such as looking at a real
   device, is not a task: the pull request says that it is pending.
5. Run `npx --no guild openspec validate <name> --strict` and correct what it reports.

## 3. Ask for approval

Commit the specification. Then show, in the language of the person and without asking them to open a file:

- what will change for the people who use the product;
- the decisions that you took, with the alternative that you rejected;
- what stays out;
- where the files are.

If the profile asks for an approval of this change, name it here. End with one question: whether they approve
the specification. Then stop. If they ask for a correction, change the files, validate again and ask again.

## 4. Build

Do the tasks in order, with the method for tests. Tick each one in `tasks.md` only when its verification has
passed. If the code shows that the specification is wrong, stop, correct it and ask for approval of the
difference.

## 5. Archive

When every task is ticked, the suite passes and `guild-review` has ended, and before the pull request:

1. Run `npx --no guild openspec archive <name> --yes`. It moves the change and updates `openspec/specs`.
2. Run `npx --no guild openspec validate --specs --strict`.
3. Commit it in the same branch.

## Several repositories

Each repository has a specification with its own part and the same name of change. Write all of them, and ask for
one approval that covers them. The coordination repository has none, unless its own files change.
