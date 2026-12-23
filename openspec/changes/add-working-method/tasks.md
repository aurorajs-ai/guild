# Tasks

Each group is one pull request. A task that depends on the model is checked with real sessions and recorded in
`manual-checks.md`, with the model and the versions: three runs in a row must pass.

## 1. Data for the method

- [x] 1.1 Make `guild session-start` return the message and the context separately and `bootstrap.mjs` place each one; verify with tests that the developer sees no message when nothing is missing and that an invalid profile leaves the session usable
- [x] 1.2 Build the context from the profile; verify with tests in a single repository, a coordination repository, a code repository, a worktree with and without packages, without Superpowers, with missing values and without identity, and measure in a real session what happens with a context of more than 10,000 characters
- [x] 1.3 Add `guild openspec`; verify on the three systems the fixed version, the exit code, arguments with spaces and quotes, and a whole change from `new change` to `archive` in a repository cloned inside another one
- [x] 1.4 Document both in `README.md`; verify that each documented command runs as written

## 2. Triage and tests

- [x] 2.1 Record how Claude behaves without the method in the scenarios of `work-triage` and of the test-first requirement; verify that `manual-checks.md` holds each result
- [x] 2.2 Write `method.md` with the sizes, clear request, approval, test first and own branch, in 80 lines at most; verify with a test of its length and with the same scenarios in real sessions

## 3. Specification

- [x] 3.1 Write the `guild-spec` skill; verify in real sessions a medium change with and without a specification, a complex one, a person who refuses the specification and a request for two repositories
- [x] 3.2 Verify with a test that every `guild` command named in the skills exists and carries `npx --no`

## 4. Review

- [x] 4.1 Write the `guild-review` skill and the text of the reviewer; verify in real sessions with a project that has a planted defect, a missing requirement and a useless test, and with a finding that is wrong
- [x] 4.2 Add the security review; verify in real sessions a minor change inside the surface and one outside

## 5. Pull request

- [ ] 5.1 Write the `guild-pull-request` skill with the record; verify in real sessions a minor change, whose pull request always says the size and its reason, a medium one, a skipped review, a failing suite and a project with its own template
- [ ] 5.2 Verify the case without `gh`: the branch is pushed and the person receives the text

## 6. Merge and cleanup

- [ ] 6.1 Add `guild prune` from the script of Catalyst; verify with tests on the three systems, with real Git repositories, a merged branch, one with later commits, an open pull request, uncommitted changes, a branch in use, a remote branch that moved, and GitHub out of reach
- [ ] 6.2 Add the offer to `guild-pull-request` and its line to `method.md`; verify in real sessions, with a `gh` that answers as each case needs: yes with every check passing, yes with a failure that Claude corrects, yes with a failure that needs a decision, yes with a conflict, yes with a branch that another person moved, no checks, a refused merge, no, and a session where nobody can answer
- [ ] 6.3 Verify the whole path once with a real pull request on GitHub

## 7. Integration

- [ ] 7.1 Extend the test with the packed file: the new files, the context in a real session and `guild openspec`; verify on the three systems
- [ ] 7.2 Check each scenario of the six specs against its test or its manual result; verify that none is left without evidence

## Workflow follow-up

- Review the whole change with fresh context before the last pull request.
- Try the method in a real project before the next change of the roadmap.
- Archive the change after the merge.
