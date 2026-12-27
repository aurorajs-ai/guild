## Purpose

Keeps the tasks of a project where the whole team and its agents can read them, and shares each change without
disturbing the work of anybody.

## ADDED Requirements

### Requirement: Tasks in the main branch
The tasks SHALL be Backlog.md files in the main branch of the repository, open and finished ones, with the statuses
To Do, Queued, In Progress, Blocked and Done.

#### Scenario: Decision of a finished task
- **WHEN** a person asks about something that was agreed in a finished task
- **THEN** Claude finds it among the files of the project

### Requirement: A change is shared when it is made
`guild board run` SHALL run a command of Backlog.md on the last version of the remote main branch and share its
result in the same operation. If it cannot be shared, the change MUST NOT remain as if it had been made.

#### Scenario: Another clone
- **WHEN** Ana assigns a task and Luis refreshes the board
- **THEN** Luis sees the assignee

#### Scenario: Without a connection
- **WHEN** the remote cannot be reached
- **THEN** the command changes nothing, says why and ends with an error code

#### Scenario: Protected main branch
- **WHEN** the remote refuses the push because the branch is protected
- **THEN** the command changes nothing and says which permission is needed

### Requirement: The work of the developer is not touched
A change of the board MUST NOT change the branch, the files or the commits of any checkout of the developer, and
MUST NOT share any of them.

#### Scenario: Unfinished work
- **WHEN** the main checkout is on a task branch with uncommitted changes and a task is edited
- **THEN** the change reaches the main branch and the checkout stays as it was

#### Scenario: Tests of the project
- **WHEN** the tests or a linter of the project run on every file below its root
- **THEN** they do not find another copy of the code in the folder of the board

### Requirement: One number for each task
Two shared tasks MUST NOT have the same number, and neither two decisions. When two people create one at the same time,
the one that is shared later SHALL receive another number before anybody else sees it.

#### Scenario: Two tasks at the same time
- **WHEN** Ana and Luis create a task from the same version of the board
- **THEN** both tasks are shared with different numbers and the first one keeps its own

#### Scenario: Two decisions at the same time
- **WHEN** Ana and Luis make a decision from an answer, each one in an open board
- **THEN** both decisions are shared with different numbers, and each question keeps the link to its own

#### Scenario: Two decisions with the same title
- **WHEN** Ana and Luis create at the same time decisions whose titles are equal or differ only in capital letters
- **THEN** both are shared, in files with different names, and the board keeps working on the three systems

### Requirement: No text is lost
When the task that a command edits changed in the remote during the operation, Guild SHALL NOT overwrite it.

#### Scenario: Same task at the same time
- **WHEN** two people edit the same task and the second push is refused
- **THEN** the second command says that the task changed, and the first change stays

### Requirement: Open board
`guild board` SHALL open the terminal board of Backlog.md with the last version, from any branch, and `guild board --web`
its web board. While it is open, Guild SHALL show the changes of the team and share what is edited there. When it closes, it SHALL say whether something was not shared.

#### Scenario: Change of another person
- **WHEN** the board is open and another clone shares a new task
- **THEN** the task appears without opening the board again

#### Scenario: Task edited in the board
- **WHEN** a person changes a task in the terminal or in the web board
- **THEN** the change reaches the main branch without another command

#### Scenario: Edit that meets another one
- **WHEN** an edit made in the board meets another version of the same task
- **THEN** the version of the team stays, the other one is kept in a file and the person is told where it is

### Requirement: No program from the board
Guild MUST NOT run a program that the settings or the tasks of the remote contain.

#### Scenario: Program in a task
- **WHEN** another person shares a task with `onStatusChange`
- **THEN** Guild does not run it, does not use that version of the board and names the file

#### Scenario: Editor in the settings
- **WHEN** the settings of the team have an editor, and a person without one opens a task in the editor from the board
- **THEN** Guild does not run the editor of the settings

#### Scenario: Address of the web board
- **WHEN** the settings of the team say an address for the web board
- **THEN** the web board only listens on the computer of the person

### Requirement: Texts of several lines
`guild board run` SHALL take from the input the text of an option whose value is `-`, on the three systems.

#### Scenario: Description of two lines
- **WHEN** a person gives a description of two lines through the input, and an acceptance criterion after it
- **THEN** the task has the two lines and the criterion

### Requirement: One repository
In a project with several repositories, `guild board` SHALL say that the board is not available there yet, and the
method SHALL work without tasks.

#### Scenario: Several repositories
- **WHEN** a person asks for a medium change in a project with `back` and `front`
- **THEN** Claude does it without a task and does not fail
