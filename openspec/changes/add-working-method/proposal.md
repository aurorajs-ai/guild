# Proposal

## Why

Guild installs a profile that says what a project is, but nothing yet says how to work in it. Claude decides
alone whether a request needs a specification, a test or a review, and the person who merges cannot see what
was skipped. This change adds that way of working and leaves its trace in each pull request.

## What Changes

- Classify every request as minor, medium or complex before changing code. The size decides whether it needs
  a specification and how many reviewers.
- Require a failing test first whenever the behavior of the code changes, whatever the size. Text, formatting
  and purely visual changes need no test.
- Review with fresh context: one reviewer for a medium change and two independent ones for a complex change.
  Each finding is checked against the code before it is fixed.
- Review the security of any change that touches the security surface of the profile, whatever its size.
- Stop and ask before a change that the profile says a person must approve.
- Write a fixed record in each pull request: size, specification, tests, reviews and security, with what was
  skipped and why. It informs the person who merges and blocks nothing.
- Offer, for each pull request that Claude opens, to merge it and clean up. With a yes, Claude watches the checks
  corrects what fails and merges only when all of them pass. With a no, the person merges as before.
- Add `guild prune`, which removes the branches and worktrees whose pull request was merged.
- Give Claude the relevant values of the profile when a session starts, also inside a code repository.
- Add `guild openspec`, which runs the OpenSpec version that Guild fixes, in the current repository.
- Split step 2 of the roadmap: this change is the way of working; business rules and processes come next.

Out of scope: business rules and processes, the board, the dispatcher, creating worktrees, hooks that block, and a
check that the record is true.

## Capabilities

### New Capabilities

- `work-triage`: how a request is understood and classified, and when a person must approve it first.
- `work-specification`: when a change has a specification, where it lives and who approves it.
- `work-quality`: tests, reviews with fresh context and the security review.
- `work-record`: what each pull request says about how the change was made.
- `work-merge`: who merges a pull request, under which conditions, and what is cleaned up afterwards.
- `session-context`: the values of the profile that Claude knows from the start of a session.

### Modified Capabilities

None.

## Impact

- **Installed files**: `.guild/method.md` grows, and three skills are added: `guild-spec`, `guild-review` and
  `guild-pull-request`. `guild update` delivers them.
- **Code**: the session-start command and its bootstrap, and two new commands.
- **Dependencies**: none new. OpenSpec is already a fixed dependency.
- **Cost**: medium and complex changes use one or two more agents for each review.
- **Catalyst**: no change. `guild prune` starts from its `worktree:prune` script and its tests, without what only
  Catalyst needs. The texts are written for Guild.
