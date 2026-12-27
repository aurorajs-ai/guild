# Spec Delta

## ADDED Requirements

### Requirement: Folder of the worktrees
Guild SHALL make Git ignore `.claude/worktrees/` in every repository where it is installed.

#### Scenario: Status with a worktree
- **WHEN** a worktree exists and a person runs `git status` in the main checkout
- **THEN** the folder of the worktrees does not appear

#### Scenario: Project that updates Guild
- **WHEN** `guild update` runs in a project of an earlier version
- **THEN** the folder is ignored, and the other lines of `.gitignore` do not change
