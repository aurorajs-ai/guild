## ADDED Requirements

### Requirement: Board ready
`guild check` SHALL report a board that is missing, one without the statuses that Guild uses, one whose last status is
not Done, one that reads the tasks of other branches and one whose settings run a program. Each one SHALL have the way
to resolve it, and the repository is not ready until then. It SHALL also say when GitHub reports the main branch as
protected, which does not make the repository not ready, because GitHub does not say who can push to it.

#### Scenario: Existing board without a status
- **WHEN** the board of the project does not have Queued
- **THEN** the report names it and the file where it goes, and the repository is not ready

#### Scenario: Board that reads other branches
- **WHEN** the settings of the board do not have `check_active_branches: false`
- **THEN** the report gives the command that sets it, and the repository is not ready

#### Scenario: Protected main branch
- **WHEN** GitHub reports the main branch as protected
- **THEN** the report says that the team needs to push to it without a pull request

#### Scenario: GitHub cannot be read
- **WHEN** `gh` is not available
- **THEN** the report says that the protection was not checked, and the repository can still be ready
