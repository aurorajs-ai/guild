## ADDED Requirements

### Requirement: Size of a prepared task
When a request is to work on an existing task, Claude SHALL use the size that the task records and MUST NOT decide it
again. If the work turns out to be larger, the new size SHALL be written in the task.

#### Scenario: Task with a size
- **WHEN** a person says "let's work on T-12" and the task is medium
- **THEN** Claude follows the steps of a medium change without classifying it

#### Scenario: Task without a size
- **WHEN** the task was created by hand and has no size
- **THEN** Claude decides it, says it and writes it in the task
