# project-profile Specification

## Purpose
Holds the data that makes Guild specific to a project, so that the method itself contains no
knowledge of a technology or a client.

## Requirements

### Requirement: One profile per project
A project SHALL have exactly one profile, versioned in Git. In a project with several repositories,
Guild MUST read it from the coordination repository, whatever repository the command runs in.

#### Scenario: Command inside a code repository
- **WHEN** a developer runs `guild check` inside `front`
- **THEN** Guild uses the profile of the coordination repository

#### Scenario: Code repository with its own profile
- **WHEN** `guild init` runs in a coordination repository and `back` has its own profile
- **THEN** it writes nothing and says which file must be removed

### Requirement: Mandatory data
The profile SHALL hold these mandatory data: purpose, users, language and business terms of the project;
team and lead; path, main branch, owner and commands of each repository; architecture and the changes
that need approval; an example of each triage tier; and the security surface.

#### Scenario: Incomplete profile
- **WHEN** a mandatory value has no answer
- **THEN** the profile is still valid and the value is reported as missing

### Requirement: Optional data
The profile SHALL accept environments, external systems, dates and the first business rules as
optional data.

#### Scenario: Optional value absent
- **WHEN** a profile has all mandatory data and no environments
- **THEN** the project is reported as complete

### Requirement: Pending values are explicit
A value that nobody knows yet SHALL be recorded as pending with the person who must answer it. Guild
MUST NOT record an assumed value as an answer.

#### Scenario: Unknown test command
- **WHEN** the developer does not know the test command of `back`
- **THEN** it is recorded as pending with a responsible person of the team

### Requirement: A responsible person for every missing value
Every missing mandatory value SHALL have a responsible person: the one recorded with it, otherwise the
owner of its repository, otherwise the project lead.

#### Scenario: No person recorded
- **WHEN** the format command of `front` is missing and has no recorded person
- **THEN** the owner of `front` is reported as responsible

### Requirement: Commands that do not apply
A repository command SHALL accept the answer "does not apply" with a reason, and that answer counts as
complete.

#### Scenario: No build step
- **WHEN** the build command is recorded as not applicable with a reason
- **THEN** it is not reported as missing

### Requirement: Invalid profiles are refused
Guild SHALL refuse a profile with an unknown key, a duplicated identifier, a person outside the team or
an invalid value, and MUST name the exact position of the error.

#### Scenario: Unknown responsible person
- **WHEN** a pending value names a person who is not in the team
- **THEN** the command fails and names the value and the person

### Requirement: No secrets in the profile
The profile SHALL hold no credentials. It names where a secret is kept, never its content.

#### Scenario: Field for a token
- **WHEN** a developer adds a `token` key to the profile
- **THEN** the profile is refused as an unknown key
