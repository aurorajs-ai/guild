# Spec Delta

## MODIFIED Requirements

### Requirement: Profile values at session start
When a session starts, continues or is compacted, Guild SHALL give Claude the language of the project, the
examples of each size, the changes that need approval, the security surface, the developer of the clone, and
the branch, the commands and the ports of the current repository. It MUST NOT shorten a value of the profile.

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
- **WHEN** neither the checkout nor the main one has the packages of Guild
- **THEN** the developer and Claude receive the existing warning, without the context

#### Scenario: Worktree without packages
- **WHEN** a session starts in a worktree without packages and the main checkout has them
- **THEN** Claude receives the context, as in the main checkout
