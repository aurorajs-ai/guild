# guided-setup Specification

## Purpose
Guides a person through the personalization of Guild for a project until the mandatory data is
answered or has someone responsible for it.

## Requirements

### Requirement: Structural questions in the terminal
`guild init` SHALL ask for the project name, the number of repositories, their paths and owners, the
team and its lead. It MUST then name `/guild-setup` as the next step.

#### Scenario: End of init
- **WHEN** `guild init` finishes
- **THEN** it lists the data still missing and tells the developer to run `/guild-setup`

### Requirement: Unattended installation
`guild init` SHALL accept its answers from a file, and MUST fail without writing anything when a
structural answer is absent and there is no terminal to ask in.

#### Scenario: Missing answer without a terminal
- **WHEN** `guild init` runs in continuous integration without the project lead
- **THEN** it exits with an error that names the missing answer and writes no file

### Requirement: Read before asking
`/guild-setup` SHALL look for each value in the project before asking. It MUST show the proposed value
and the file it comes from, and record it only after confirmation.

#### Scenario: Test command found
- **WHEN** a repository declares a test command in its own files
- **THEN** the interview shows the command and its source, and asks for confirmation

#### Scenario: Packages not installed
- **WHEN** `/guild-setup` runs in a clone without its packages
- **THEN** no other package is downloaded and the person is told to install them

### Requirement: One question at a time
`/guild-setup` SHALL ask one question at a time and record each answer before the next question.

#### Scenario: Interrupted interview
- **WHEN** the session closes after five answers
- **THEN** the next run of `/guild-setup` keeps them and continues with the first missing value

### Requirement: Commands are proven
A repository command SHALL be recorded as verified only after it ran in that repository and started
correctly. The person MUST approve each command before it runs.

#### Scenario: Command that does not exist
- **WHEN** the proposed test command cannot be started
- **THEN** it is not recorded as verified and the person is asked again

#### Scenario: Program that only Guild can find
- **WHEN** the proposed command exists only among the programs that `npx` lends to Guild
- **THEN** it is not recorded as verified

#### Scenario: Failing tests
- **WHEN** the test command runs and some tests fail
- **THEN** the command is verified and the failure is shown to the person

### Requirement: Empty projects
In a project without code, `/guild-setup` SHALL help to decide the technology and the architecture, and
record as pending the commands that cannot exist yet.

#### Scenario: New repository
- **WHEN** the interview runs in an empty repository
- **THEN** it asks about technology and architecture and leaves the commands pending with their owner

### Requirement: Limited interview
`/guild-setup` SHALL accept a repository identifier to ask only for the data of that repository.

#### Scenario: One repository
- **WHEN** a developer runs `/guild-setup back`
- **THEN** only the missing data of `back` is asked
