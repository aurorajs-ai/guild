# Spec Delta

## Purpose

Lets a person decide a merge once and leave the waiting and the cleanup to Claude.

## ADDED Requirements

### Requirement: Offer to merge
Each time Claude opens a pull request, it SHALL ask the person whether it should merge it and clean up. A yes
SHALL cover only that pull request at its current commit. Without a yes, Claude MUST NOT merge.

#### Scenario: Pull request opened
- **WHEN** Claude opens a pull request in a session with a person
- **THEN** it asks whether it should merge it and clean up

#### Scenario: Second pull request
- **WHEN** the person said yes to one pull request and Claude opens another one for a different request
- **THEN** it asks again

#### Scenario: The person says no
- **WHEN** the person answers no
- **THEN** the pull request stays open and the person merges it

#### Scenario: Nobody can answer
- **WHEN** Claude works in a session without a person, or `gh` is not available
- **THEN** it does not ask and does not merge

### Requirement: Merge only when every check passes
After a yes, Claude SHALL watch the checks in the background. It SHALL merge only when at least one check exists,
each one passed or was skipped, and the commit is the one of the yes. Without any check, it SHALL merge only after
a second yes.

#### Scenario: Every check passes
- **WHEN** every check passes and the commit has not changed
- **THEN** Claude merges the pull request, cleans up and says what was removed

#### Scenario: No checks
- **WHEN** no check exists five minutes after the pull request was opened
- **THEN** Claude says so and asks whether to merge without them

#### Scenario: The branch moved
- **WHEN** the branch has another commit than the one of the yes
- **THEN** Claude does not merge and asks again

#### Scenario: Several repositories
- **WHEN** a request has one pull request in each of two repositories and the person says yes to both
- **THEN** Claude merges none until the checks of both pass

### Requirement: Failure stops the merge
When a check fails or is cancelled, the pull request has conflicts or the merge is refused, Claude SHALL NOT merge
or clean up, and SHALL report the error. The yes ends there. A lost connection is not a failure.

#### Scenario: A check fails
- **WHEN** one check fails
- **THEN** Claude names the check and its error, and the pull request stays open

#### Scenario: Correction after a failure
- **WHEN** Claude pushes a correction to that pull request
- **THEN** it asks again before it merges

#### Scenario: Merge refused
- **WHEN** the checks pass but the host or the permissions refuse the merge
- **THEN** Claude reports it and leaves the merge to the person

#### Scenario: Lost connection
- **WHEN** the watch ends because the host cannot be reached
- **THEN** Claude reads the checks again and decides on what the host reports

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

#### Scenario: Work that is not in the pull request
- **WHEN** a merged branch has later commits, or its worktree has uncommitted changes
- **THEN** the branch and its worktree stay

#### Scenario: Branch in use
- **WHEN** a merged branch is checked out in the main checkout, or the command runs from its worktree
- **THEN** it stays and the reason is printed

#### Scenario: GitHub cannot be read
- **WHEN** the command cannot read the pull requests
- **THEN** it prints the error, removes nothing and ends with an error code
