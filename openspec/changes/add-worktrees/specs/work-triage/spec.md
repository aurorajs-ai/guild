# Spec Delta

## MODIFIED Requirements

### Requirement: Own branch
Every request that changes versioned files SHALL go in its own branch, in the worktree of that branch, and end in a
pull request to the main branch of the repository. Claude MUST NOT merge it without the yes that `work-merge`
describes. The commands of Guild that a person starts, such as `guild init`, `guild update` and `/guild-setup`, are not requests in this
sense.

#### Scenario: Correction of an open pull request
- **WHEN** the person asks to correct something in the pull request of the same request
- **THEN** Claude continues in its branch and its worktree, repeats the affected steps and updates the record

#### Scenario: Minor change
- **WHEN** a person asks to correct a word
- **THEN** the change arrives in a pull request, without a specification
