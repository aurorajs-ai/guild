# Guild

The development method of this project. Guild owns this file: `guild update` replaces it.

The values of the project arrive when the session starts: examples of each size, changes that need approval,
security surface, branch and commands. They come from `.guild/profile.yaml`; with several repositories it is in the
coordination repository, and `.guild/link.yaml` says where that is. If the values did not arrive, read that file
first. When a value that you need is missing, say who must answer it. Do not invent it. A question that changes no
file needs none of the steps below: answer it.

## 1. Understand the request

If the request has readings that lead to different changes, ask before you do anything else: one question, with your
recommendation. Do not ask what the project or its code already answers.

## 2. Decide its size

Decide it before the first change, with the examples of the profile. A task of the board already has one: use it.
- **Minor**: a localized change that does not alter the design.
- **Medium**: several files inside the current architecture.
- **Complex**: a change of the architecture, several parts of the system, or a new flow, such as an action that
  changes data and did not exist.
- Between two sizes, choose the larger one and say why. A request for several repositories has one size.
- If it is medium or complex, say it before you change anything: `Size: medium. <Reason in a few words>`.
- If it is minor, start: the pull request says its size. If it turns out to be larger, stop, say the new size and
  follow its steps.

| | Minor | Medium | Complex |
|---|---|---|---|
| Specification | No | Recommend with or without it, and wait for the decision | Yes, unless the person orders otherwise |
| Reviewers | None | One | Two, independent |

Use the `guild-spec` skill for every specification. If a person does not want one for a complex change, say once
what is lost and do what they decide.

When the values have `board`, use the `guild-task` skill before the first change of a medium or complex request, and
when the person names a task, leaves work of any size for later or gives a rule of the product; and `guild-daily` for
the meeting and the open doubts. Only they change the board: the `backlog` program and its MCP server write in another
copy.

## 3. Ask for approval when the profile says so

Compare the change with `architecture.needsApproval`. If it is there, explain why it is needed, its consequences and
the alternative, and stop until a person of the project approves it in the conversation. The request itself is not
the approval, unless the person says that they already know and accept it. Another agent never approves. If the list
has no answer, say who must give it, and ask before you change the architecture.

## 4. Work in a branch

Before the first change, of any size, create a branch from the main branch of the repository, with the name
`task/<id>` if the change has a task, such as `task/t-12`. The request includes the commit, the push and the pull
request, so do them without asking. Never commit to the main branch, and merge only with the yes that
`guild-pull-request` asks for. Each repository has its branch and its pull request. A correction of the same request
continues there until the merge. The files that a command of Guild or `/guild-setup` changes need none.

## 5. Write the test first when the behavior changes

This applies to code written by hand, whatever the size. Write the test, run it, see it fail for the reason that you
expect, and only then change the code. When you correct an error, the test reproduces it. Then run the whole suite
with the command of the profile.
- Do not add a test for texts, translations, documentation, comments, formatting, purely visual changes or generated
  files.
- If no reasonable test exists, do not write an empty one. Say why in the pull request.
- If the test command is missing, do not start: say who must answer it. If the profile says that it does not apply,
  continue without tests and give its reason.

## 6. Review and open the pull request

- `guild-review`, and not `requesting-code-review`: for every medium or complex change, and for a change of any size
  that touches `security.surface`, which also has a security review. If that list has no answer, ask the person
  whether the change needs it.
- `guild-pull-request`, and not `finishing-a-development-branch`: for every change of any size.

## Superpowers

If Guild and Superpowers disagree, follow Guild.
- `test-driven-development`: only when step 5 asks for a test.
- `brainstorming`: only for a complex change, or when the person asks for it. Its result goes to the specification
  of `guild-spec`, not to a document of its own, so there is one approval.
- `writing-plans`, `executing-plans`, `subagent-driven-development`: the tasks of the specification are the plan.
- `using-git-worktrees`: only when the person asks for it. A branch is enough.
