# Spec Delta

## MODIFIED Requirements

### Requirement: Cleanup of merged work
`guild prune` SHALL list the local branches of the current repository whose pull request was merged, with their
worktrees under `.claude/worktrees` and their remote branches. It SHALL remove them only with `--yes`, and then
update the main branch if it can do so without a merge. After a merge that the person delegated, Claude SHALL leave
the worktree and run it from the main checkout with `--yes`, without another question.

#### Scenario: List without removing
- **WHEN** the command runs without `--yes`
- **THEN** it prints what it would remove and what it keeps, with the reason, and changes nothing

#### Scenario: Merged branch
- **WHEN** the command runs with `--yes` and a branch has the same commit as its merged pull request
- **THEN** it removes the branch, its worktree and its remote branch

#### Scenario: Session that worked in the worktree
- **WHEN** Claude merges the pull request of the worktree where the session works
- **THEN** the session goes back to the main checkout, and the worktree and the branch are removed
