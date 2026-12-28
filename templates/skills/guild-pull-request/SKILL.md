---
name: guild-pull-request
description: Verify a finished change for the last time, write its description with the record of Guild, open its pull request, and merge it if the person says yes. Use at the end of every change of any size, to update an open pull request after a correction, and when the person asks to merge it.
allowed-tools: Bash(npx --no guild prune:*), Bash(npx --no guild board sync), Bash(npx --no guild worktree add:*)
---

# Pull request

The person who merges sees only the pull request. It must say what changes and how the change was made, also what
was skipped.

## 1. Verify

Run now the whole suite with the test command of the profile, and the format command. Read the result: an earlier
one does not count. Commit, and check that nothing of the change is left out of the commit.

If a test fails because of the change, correct it. If it fails for another reason, check it on the main branch and
do not touch it: the record names it and you tell the person.

## 2. Write the description

Write it in `project.language`, to a new file in the temporary folder, with the repository, the branch and the last
commit in its name, because another session can have left its own there. If the file exists, choose another name: never
publish a text that you did not write now. Leave that file there and do not mention it.

1. If the repository has a template, fill it in and keep its headings. Look for `pull_request_template.md`, in any
   case, in the root, `.github` and `docs`, and for the folder `.github/PULL_REQUEST_TEMPLATE`.
2. Without a template, say in a few lines what changes for the people who use the product, and why.
3. Name what a person must check or know before the merge, when there is something.
4. End with the record.

## 3. The record

Always these six lines, in this order. Their names stay in English, because a program can look for them. What
follows each name is in `project.language`.

```markdown
## Guild

- **Task:** T-12.
- **Size:** medium. Several files, no new architecture.
- **Specification:** none. @ana chose to go without it.
- **Tests:** 6 new, each one failed first. The whole suite passes.
- **Review:** 1 reviewer. 2 findings corrected, 1 discarded: the empty cart already returns 0.
- **Security:** the change does not touch the surface.
```

- **Task**: its identifier; or that a minor change has none; or that the project has no board; or why there is none.
- **Size**: the size and its reason.
- **Specification**: the folder where it is archived; or that a minor change has none; or that there is none and who
  decided it.
- **Tests**: how many are new and failed first, and the result of the whole suite with the name of each test that
  fails. Without new tests, the reason.
- **Review**: how many reviewers, and the findings corrected and discarded with their reason; or that a minor change
  has none; or that there was none and who decided it.
- **Security**: the review that ran and its result; or that the change does not touch the surface; or what the person
  decided when the profile has no surface.

Write only what happened in this change. If a step was skipped, failed or could not be checked, say so. Name a person
as `@id`, with the `developer` that arrived with the session. If there is none, write "the person in the session" in
`project.language`, and do not deduce a name from Git or from the team.

## 4. Open it

1. Push the branch.
2. If `gh` works in this repository, run `gh pr create` with `--base <main branch>`, `--head <branch>`, `--title` and
   `--body-file`. The title follows the style of the last commits.
3. If `gh` is absent or is refused, do not look for another way to open it. Give the person the title and the complete
   description, ready to copy, and the branch where it goes.

With several repositories, open one in each. Each record speaks of its own repository, except the size, which is of
the whole request. Each description says which others belong to the same request, and the order of the merges when
it matters.

## 5. Offer the merge

End with the address of the pull request, what the person must know, and one question: whether you should merge it when
every check passes, correct what fails, and remove the branches that are already merged. With several repositories,
one question names all the pull requests.

- The yes covers these pull requests, at the commits that they have when you ask, and your later corrections of a
  check that fails or of a conflict. For any other commit, yours or of another person, and for another pull request,
  ask again.
- If the person already asked for the merge in this request, that is the yes. "Do what you recommend" is not.
- Without a yes, do not merge. Do not ask when nobody can answer, or when you could not open the pull request with
  `gh`.

With a yes, read `merge.md`, beside this file, and follow it.

## A correction later

If the person asks for a correction of the same request, look first at the state of the pull request.

- **Open**: continue in its worktree, which `npx --no guild worktree add <branch>` finds or creates. Repeat the steps
  that the correction affects, push, and update the description with `gh pr edit --body-file`, so that the record is
  true again. Then offer the merge again.
- **Merged or closed**: start another worktree, with a new branch, and open another pull request.

If the change has an archived specification and the correction makes it false, correct `openspec/specs` and the
archived change in the same commit.
