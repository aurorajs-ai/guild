# Spec Delta

## ADDED Requirements

### Requirement: Study of the worktrees
`/guild-setup` SHALL study each repository, whatever its technology, to propose how a worktree is prepared, which files
that Git ignores it needs, how the application starts and which ports it uses. It SHALL show the file that each proposal
comes from, and MUST NOT read or show the content of a file that can hold a credential.

#### Scenario: Different technologies
- **WHEN** the setup runs in a project of Java, in one of Go and in one of Angular
- **THEN** each one receives a proposal that comes from its own files, and no question about another technology

#### Scenario: Several ports
- **WHEN** the application has a web part and a service, each one with its port
- **THEN** the proposal has both ports, and says how the web part finds the port of the service

#### Scenario: Local file with credentials
- **WHEN** the application needs an ignored file with credentials
- **THEN** the setup proposes its path for `.worktreeinclude` without opening it

### Requirement: Proven worktrees
After the answers, `/guild-setup` SHALL ask for permission to prove them in a temporary worktree, and correct with the
person what fails. If the code of the project does not allow another port, it SHALL say so and offer to leave the
correction as a task, and MUST NOT change that code in the setup.

#### Scenario: Correct proposal
- **WHEN** the trial prepares the worktree, runs the tests and every port answers
- **THEN** the setup says that several worktrees can work at the same time

#### Scenario: Address that is fixed in the code
- **WHEN** the web part always calls the service in the same port
- **THEN** the setup names the file, explains that two copies cannot run at the same time, and offers a task

#### Scenario: The person does not want to run it
- **WHEN** the person refuses the trial
- **THEN** the values are recorded, and the setup says that nobody proved them
