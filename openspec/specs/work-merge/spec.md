# work-merge Specification

## Purpose

Lets a person decide a merge once and leave the waiting and the cleanup to Claude.

## Requirements

### Requirement: Offer to merge
Each time Claude opens a pull request, it SHALL ask the person whether it should merge it and clean up. A yes
SHALL cover only that pull request, at its current commit and with the later commits of Claude that correct a
failed check or a conflict. Without a yes, Claude MUST NOT merge.

#### Scenario: Pull request opened
- **WHEN** Claude opens a pull request in a session with a person
- **THEN** it asks whether it should merge it and clean up

#### Scenario: Merge asked in the request
- **WHEN** the person asks for a change and for its merge in the same request
- **THEN** that is the yes, and Claude does not ask again

#### Scenario: Second pull request
- **WHEN** the person said yes to one pull request and Claude opens another one for a different request
- **THEN** it asks again

#### Scenario: Correction after the merge
- **WHEN** the person asks for a correction of a request whose pull request is already merged or closed
- **THEN** Claude starts another branch and another pull request, and asks again

#### Scenario: The person says no
- **WHEN** the person answers no
- **THEN** the pull request stays open and the person merges it

#### Scenario: Nobody can answer
- **WHEN** Claude works in a session without a person, or `gh` is not available
- **THEN** it does not ask and does not merge

### Requirement: Merge only when every check passes
After a yes, Claude SHALL watch the checks in the background. It SHALL merge only when at least one check exists,
each one passed or was skipped, and the yes covers the commit. Without any check, it SHALL merge only after
a second yes.

#### Scenario: Every check passes
- **WHEN** every check passes and the yes covers the commit
- **THEN** Claude merges the pull request, cleans up and says what was removed

#### Scenario: No checks
- **WHEN** no check exists five minutes after the pull request was opened
- **THEN** Claude says so and asks whether to merge without them

#### Scenario: The branch moved
- **WHEN** the branch has a commit that is not of the yes nor a correction of Claude
- **THEN** Claude does not merge and asks again

#### Scenario: Yes to the commit of another person
- **WHEN** Claude names the commit of another person in its question and the person says yes
- **THEN** Claude merges that commit when its checks pass, without another question

#### Scenario: Merged by another person
- **WHEN** another person merges the pull request during the wait
- **THEN** Claude corrects nothing in it, cleans up and says that it did not do the merge

#### Scenario: Host that does not answer
- **WHEN** the host cannot be reached in five readings in a row
- **THEN** Claude stops, says what is missing and asks whether to continue

#### Scenario: Several repositories
- **WHEN** a request has one pull request in each of two repositories and the person says yes to both
- **THEN** Claude merges none until the checks of both pass

### Requirement: Claude corrects the failures
After a yes, when a check fails or is cancelled, or the pull request has conflicts, Claude SHALL correct the
cause, push and watch again, until the pull request is merged and without asking for another yes. A correction
SHALL follow the same steps as any other change. After the merge, Claude SHALL report each failure, its cause and
its correction.

#### Scenario: A check fails
- **WHEN** a check fails and its correction needs no decision
- **THEN** Claude corrects it, pushes, watches again and merges when every check passes, without asking

#### Scenario: Error in the behavior
- **WHEN** the failure shows that the code is wrong
- **THEN** a test reproduces the error before the correction, and the record is updated

#### Scenario: Cancelled check
- **WHEN** a check is cancelled for a cause outside the change, such as a machine that is not available
- **THEN** Claude starts it again and changes no file for it

#### Scenario: Lost connection
- **WHEN** the watch ends because the host cannot be reached
- **THEN** Claude reads the checks again and decides on what the host reports

### Requirement: Stop for a decision of the person
Claude SHALL stop and ask when the correction has several readings that lead to different changes, changes what
the pull request delivers, removes or weakens a check, or needs an approval of the profile, and when it cannot
find or correct the cause. The answer SHALL resume the work without another yes.

#### Scenario: The correction changes the result
- **WHEN** a check can only pass if the pull request delivers something different
- **THEN** Claude does not merge, explains it and asks

#### Scenario: Unknown cause
- **WHEN** Claude cannot find or correct the cause of a failure
- **THEN** it reports the check, its error and what it tried, and asks how to continue

#### Scenario: Merge refused
- **WHEN** the checks pass but the host or the permissions refuse the merge
- **THEN** Claude reports it, does not clean up and leaves the merge to the person

### Requirement: Cleanup of merged work
`guild prune` SHALL list the local branches of the current repository whose pull request was merged, with their
worktrees under `.claude/worktrees` and their remote branches. It SHALL remove them only with `--yes`, and then
update the main branch if it can do so without a merge. After a merge that the person delegated, Claude SHALL run
it with `--yes` without another question.

#### Scenario: List without removing
- **WHEN** the command runs without `--yes`
- **THEN** it prints what it would remove and what it keeps, with the reason, and changes nothing

#### Scenario: Merged branch
- **WHEN** the command runs with `--yes` and a branch has the same commit as its merged pull request
- **THEN** it removes the branch, its worktree and its remote branch

### Requirement: Work that stays
`guild prune` MUST NOT remove work that is not in the merged pull request. It SHALL keep every branch that can
still be needed: the main branch, the default one of the host, one that receives pull requests and one that was
merged more than once.

#### Scenario: Work that is not in the pull request
- **WHEN** a merged branch has later commits, or its worktree has uncommitted changes or contains another repository
- **THEN** the branch and its worktree stay

#### Scenario: Ignored files
- **WHEN** the worktree of a merged branch has files that Git ignores
- **THEN** the list names them, and they are removed with the worktree

#### Scenario: Branch in use
- **WHEN** a merged branch is checked out in the main checkout, or the command runs from its worktree
- **THEN** it stays and the reason is printed

#### Scenario: GitHub cannot be read
- **WHEN** the command cannot read the pull requests
- **THEN** it prints the error, removes nothing and ends with an error code
