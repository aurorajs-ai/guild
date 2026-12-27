## ADDED Requirements

### Requirement: Board at session start
When a session starts in a project with a board, Guild SHALL refresh the board and give Claude the folder with
its current version and the tasks that the developer has in progress. It MUST NOT keep the session waiting for a
remote that does not answer.

#### Scenario: Task in progress
- **WHEN** Luis opens a session and has T-12 in progress
- **THEN** Claude knows it without asking

#### Scenario: New board
- **WHEN** the project has a board and nobody has written a task yet
- **THEN** Claude knows that the project has a board

#### Scenario: Remote that does not answer
- **WHEN** the remote does not answer within the time limit
- **THEN** the session starts with the last known version, and Claude receives that it may be old
