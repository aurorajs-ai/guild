# work-specification Specification

## Purpose

Makes a large change agreed in writing before it is built, with OpenSpec, in the repository whose code
changes.

## Requirements

### Requirement: Specification by size
A complex change SHALL have an OpenSpec specification before its code. For a medium change, Claude SHALL
recommend whether to write one, with a reason, and the person decides. A minor change has none.

#### Scenario: Medium change
- **WHEN** a request is medium
- **THEN** Claude recommends with or without a specification and waits for the answer

#### Scenario: Person who does not want one
- **WHEN** the person orders a complex change without a specification after the warning
- **THEN** Claude continues without it and the pull request says so

### Requirement: Approval before code
Claude MUST NOT write code of a change with a specification until a person approves the specification.

#### Scenario: Specification written
- **WHEN** the specification is complete and valid
- **THEN** Claude shows a summary, asks for approval and changes no code meanwhile

### Requirement: Fixed OpenSpec
`guild openspec` SHALL run the OpenSpec version that Guild fixes, with the given arguments and exit code,
without a global installation. Guild MUST NOT install files in the personal folder of the developer.

#### Scenario: Machine without OpenSpec
- **WHEN** a developer runs `guild openspec --version` and has no global `openspec`
- **THEN** it prints the version that Guild fixes

#### Scenario: Newer version of OpenSpec
- **WHEN** a newer version of OpenSpec exists
- **THEN** `guild openspec` does not look for it or propose it

#### Scenario: Failing command
- **WHEN** OpenSpec ends with an error
- **THEN** `guild openspec` ends with the same exit code

### Requirement: Specification beside its code
The specification SHALL live in the repository whose code changes, also when it is cloned inside another
one, and its archive SHALL be part of the same pull request.

#### Scenario: Request for several repositories
- **WHEN** a complex request changes `back` and `front`
- **THEN** each one has a specification of its own part

#### Scenario: First specification of a code repository
- **WHEN** `guild openspec new change` runs in `back` and only the coordination repository has specifications
- **THEN** the change is created in `back` and the coordination repository does not change
