# readiness-check Specification

## Purpose
Tells a team whether Guild can work in a project and, when it cannot, exactly what is missing and who
or what resolves it.

## Requirements

### Requirement: Missing data report
`guild check` SHALL list every missing mandatory value with its meaning, the person responsible and the
command that resolves it.

#### Scenario: Missing test command
- **WHEN** the test command of `back` is pending and assigned to `ana`
- **THEN** the report shows the value, `@ana` and `/guild-setup back`

### Requirement: Readiness per repository
`guild check` SHALL state whether each repository is ready for work. Missing data of one repository
MUST NOT make another one not ready; missing data of the project affects all of them.

#### Scenario: Only one repository incomplete
- **WHEN** only `back` has a missing value
- **THEN** `back` is not ready and `front` is ready

#### Scenario: Missing project data
- **WHEN** the security surface of the project is missing
- **THEN** no repository is ready

#### Scenario: Repository without Guild
- **WHEN** `back` is cloned and does not have the Guild files
- **THEN** `back` is not ready and the report shows the command that installs them

#### Scenario: Repository not on this machine
- **WHEN** `back` is not cloned
- **THEN** `back` is not ready, the report names its expected path and `front` is ready

### Requirement: Result for other programs
`guild check` SHALL offer its result as JSON and as an exit code: zero when everything checked is
ready, and different from zero otherwise.

#### Scenario: Check of one repository
- **WHEN** a program runs `guild check --repo front --json` and `front` is ready
- **THEN** the exit code is zero and the JSON states that `front` is ready

### Requirement: Required tools
`guild check` SHALL verify that Backlog.md and OpenSpec are installed in their fixed versions, and that
Superpowers is installed, enabled and not older than the version tested with Guild.

#### Scenario: Superpowers disabled
- **WHEN** Superpowers is installed but not enabled
- **THEN** it is reported as a missing tool with the command that enables it

#### Scenario: Newer Superpowers
- **WHEN** the installed Superpowers is newer than the tested version
- **THEN** it is accepted

### Requirement: Minimum Claude Code version
`guild check` SHALL verify that the installed Claude Code is not older than the minimum version that
Guild needs.

#### Scenario: Old Claude Code
- **WHEN** the installed Claude Code is older than the minimum version
- **THEN** both versions and the command that updates it are shown

### Requirement: Warning at session start
When a Claude Code session starts and a required tool is missing, Guild SHALL warn the developer that
it will not work and show the install command for each one. The session MUST remain usable.

#### Scenario: Dependencies not installed
- **WHEN** a developer clones the repository and opens Claude Code before installing packages
- **THEN** the warning states that Guild itself is not installed and shows the install command

#### Scenario: Everything available
- **WHEN** all tools are available and no mandatory data is missing
- **THEN** the session starts without a Guild message

### Requirement: Missing data at session start
When all tools are available but mandatory data is missing, Guild SHALL show at session start how many
values are missing and which of them have the current developer as responsible.

#### Scenario: Value assigned to another person
- **WHEN** the only missing value is assigned to `ana` and the developer is `luis`
- **THEN** the message states that one value is missing and names `@ana`

### Requirement: Identity of the developer
Each clone SHALL record locally, outside Git, which team member works in it. An absent or unknown
identity is reported with the command that sets it.

#### Scenario: Clone without identity
- **WHEN** a clone has no recorded identity
- **THEN** `guild check` lists the team identifiers and the command to choose one

#### Scenario: Clone without Guild
- **WHEN** a developer records the identity and `back` does not have the Guild files
- **THEN** nothing is written in `back` and the command names it
