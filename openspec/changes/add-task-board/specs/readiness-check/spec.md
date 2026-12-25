## ADDED Requirements

### Requirement: Board ready
`guild check` SHALL report a board that is missing, one without the statuses that Guild uses or whose last status is not
Done, and a main branch that GitHub reports as protected. Each one SHALL have the way to resolve it.

#### Scenario: Protected main branch
- **WHEN** GitHub reports the main branch as protected
- **THEN** the report says that the team needs to push to it without a pull request

#### Scenario: GitHub cannot be read
- **WHEN** `gh` is not available
- **THEN** the report says that the protection was not checked, and the repository can still be ready
