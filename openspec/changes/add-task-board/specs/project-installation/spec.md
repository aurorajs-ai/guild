## ADDED Requirements

### Requirement: Board of the project
In a project with one repository, `guild init` SHALL create the configuration of Backlog.md when the project has no
board. An existing board MUST keep its folder, its prefix, its settings and its tasks.

#### Scenario: Project without a board
- **WHEN** `guild init` runs in a repository without Backlog.md files
- **THEN** the board exists with the five statuses

#### Scenario: Project with a board
- **WHEN** the repository already has a board
- **THEN** its files are unchanged
