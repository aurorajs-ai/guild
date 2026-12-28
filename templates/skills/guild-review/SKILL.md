---
name: guild-review
description: Review a finished change with reviewers that did not write it, check their findings and correct them. Use before the pull request of every medium or complex change, and of a change of any size that touches the security surface of the profile.
allowed-tools: Bash(npx --no guild board run task:*)
---

# Review of a change

Someone who did not write the change says whether it does what was asked and breaks nothing. You check what they
say before you change anything.

## Which reviews

| Change | Reviewers |
|---|---|
| Minor | None |
| Medium | One |
| Complex | Two, launched at the same time, and neither knows about the other |

Besides, a change of any size that touches `security.surface` of the profile has the security review below.
Compare the files and the behavior of the difference with that list. If the list has no answer, ask the person
whether this change needs the security review, and do what they say.

If the person orders to go without a review, obey. The pull request says that there was none and who decided it.

## 1. Prepare

Run the whole suite and commit. The review covers what your branch adds, in every repository of the request: from the
commit where it left the main branch, which `git merge-base` gives, to your last commit.

## 2. Launch the reviewers

Launch general agents with this text and nothing else. Your opinion, your doubts and what you think of the result
would guide them.

```
Read <absolute path of reviewer.md, beside this file> and follow it.

Request: <the words of the person, complete, with their later answers and decisions; with a task of the board, also its
description and its criteria, each one with its number>
Specification: <absolute path of the folder of the change, or "none">
Repositories: <for each one: absolute folder of its worktree, first commit, last commit, and its test command>
Rules of the project: <architecture.needsApproval and security.surface, with their values>
Language of the report: <the language of the person>
```

## 3. Check each finding

A finding is a claim. Read the code that it names, and reproduce the failure when you can.

- **True, and important**: correct it, with the method for tests.
- **True, and minor**: correct it if it belongs to the request and is small. If not, name it in the pull request.
- **True, but older than the change**: do not correct it. Tell the person.
- **False**: change nothing for it. Keep the reason in one sentence.

A thing that was asked and is absent is an important finding.

## 4. Review the corrections

After you correct code, and not only its tests, launch one new reviewer with the same text. Its difference goes
from the last commit that was reviewed to the new one, and one more line gives the findings that you corrected.

If this second round also has important findings that are true, stop and ask the person: explain what is left,
and whether you recommend another round, going on, or another approach. If it has only minor ones, correct them as in
step 3, run the suite, and do not launch a third reviewer.

## 5. Security review

Start the `security-review` skill of Claude Code. It reviews the current branch of the repository where the
session is. If it is not available, or the change is in another repository, launch one reviewer with the text of
step 2 and this line: `Your only subject is the security of these parts: <the parts of the surface that change>`.

Check its findings as in step 3 and review the corrections as in step 4. Do not open the pull request with a true
finding that the change adds. If it cannot be corrected, ask the person.

## 6. Mark the criteria of the task

If the change has a task, mark in it the criteria that the review confirmed, after the last correction:

1. Read the task again, because somebody can have changed its criteria:
   `npx --no guild board run task view <id> --plain`.
2. Mark them with one command: `npx --no guild board run task edit <id> --check-ac 1 --check-ac 3`.

A criterion is confirmed when a reviewer found it present and no true finding is left against it. If it was partial or
absent and you corrected it, the reviewer of the corrections must find it present. Your opinion and the tests that
pass do not confirm it. Leave without a mark the ones that no reviewer could check, such as what a person must try, and
all of them when there was no review.

## 7. Keep the result

The pull request needs these data: how many reviewers there were, how many findings you corrected and discarded
and why, whether there was a security review and which one, and what nobody could check, with each criterion of the
task that stays without a mark.
