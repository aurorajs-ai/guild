# session-context Specification

## Purpose

Lets Claude apply the method with the data of the project from the first message, without looking for it.

## Requirements

### Requirement: Profile values at session start
When a session starts, continues or is compacted, Guild SHALL give Claude the language of the project, the
examples of each size, the changes that need approval, the security surface, the developer of the clone, and
the branch and commands of the current repository. It MUST NOT shorten a value of the profile.

#### Scenario: Session in a code repository
- **WHEN** a session starts inside `back`
- **THEN** Claude receives the values of the project and the commands of `back`, not those of `front`

#### Scenario: Session in a coordination repository
- **WHEN** a session starts in the repository of the profile and the project has several repositories
- **THEN** Claude receives the branch and the commands of each repository with its path

#### Scenario: Missing value
- **WHEN** one of these values is missing
- **THEN** Claude receives that it is missing and who must answer it

#### Scenario: Values too long for the session
- **WHEN** the values do not fit in the text that Claude Code accepts from a hook
- **THEN** Claude receives none of them, the reason and the path of the profile

#### Scenario: Missing tool
- **WHEN** Superpowers is not installed and the packages of Guild are
- **THEN** the developer sees the warning and Claude also receives the context

#### Scenario: Packages not installed
- **WHEN** the checkout does not have the packages of Guild, as in a new worktree
- **THEN** the developer and Claude receive the existing warning, without the context

### Requirement: Silent context
The context SHALL NOT be shown to the developer. The messages of the readiness check keep their behavior.

#### Scenario: Everything available
- **WHEN** nothing is missing
- **THEN** the developer sees no message and Claude receives the context

#### Scenario: Profile that cannot be read
- **WHEN** the profile is not valid
- **THEN** the developer sees the error and the session stays usable
