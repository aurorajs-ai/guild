# Spec Delta

## ADDED Requirements

### Requirement: Data of the worktrees
The profile SHALL hold, as mandatory data of each repository, the command that prepares a new worktree, the command that
starts the application, and the ports that the application uses, each one with the name of its variable. Both commands
accept "does not apply" with a reason, and the ports accept an empty list.

#### Scenario: Library without an application
- **WHEN** the start command does not apply and the list of ports is empty
- **THEN** both count as complete

#### Scenario: Repeated port
- **WHEN** two ports have the same name or the same number
- **THEN** the profile is refused, with the position of the error

#### Scenario: Port that nobody declared
- **WHEN** the start command names `{API_PORT}` and the list of ports does not have it
- **THEN** the profile is refused, with the name that is missing

#### Scenario: Project that updates Guild
- **WHEN** a complete profile of an earlier version is read
- **THEN** it is still valid, and the three values are reported as missing with the person responsible
