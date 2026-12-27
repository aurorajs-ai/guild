## Purpose

Keeps the state and the assignee of each task true from its creation to the merge, without anybody having to
remember it.

## ADDED Requirements

### Requirement: Which work has a task
Claude SHALL create a task for each medium or complex request before it changes code, and for a minor one only
when the person leaves it for later.

#### Scenario: Medium request to do now
- **WHEN** a person asks for a filter and wants it now
- **THEN** Claude creates the task, settles its questions in the conversation, writes the answers in it and starts it

#### Scenario: Minor request
- **WHEN** a person asks to correct a word
- **THEN** Claude does it without a task

#### Scenario: Work for later
- **WHEN** a person asks to write down a request for later
- **THEN** Claude prepares the task, starts nothing and opens no branch

### Requirement: Start of a task
`guild board start` SHALL set In Progress and the developer of the clone as the assignee, and Claude SHALL work in the
branch `task/<id>`. It MUST refuse a finished task and one with an open functional question.

#### Scenario: Prepared task
- **WHEN** a person says "let's work on T-12" and it has no open questions
- **THEN** the task is In Progress with that person, and its branch exists

#### Scenario: Open question
- **WHEN** the task has an open functional question
- **THEN** Claude changes no code, shows the question and asks for its answer

#### Scenario: Task that waits for another one
- **WHEN** the task depends on one that is not finished
- **THEN** Claude says which one and starts it only after the person confirms

#### Scenario: Task of another person
- **WHEN** the task is assigned to Luis and Ana asks to start it
- **THEN** Claude says that it is of Luis and takes it only after Ana confirms

#### Scenario: Clone without identity
- **WHEN** the clone does not say who works in it
- **THEN** the task is not started and the command that records the identity is shown

### Requirement: Question that appears later
When a functional question appears during the work, Claude SHALL ask it. If the person cannot answer, Claude SHALL
write it in the task and move the task to Blocked.

#### Scenario: Nobody can answer now
- **WHEN** the person says that Marta must decide it
- **THEN** the task is Blocked, with the question and with Marta as the person who must answer

### Requirement: Blocked with a reason
A task SHALL move to Blocked only when a person must act, and MUST carry the reason. A task that waits for
another one stays in To Do.

#### Scenario: Reason
- **WHEN** Claude blocks a task
- **THEN** the task says what is needed and from whom

#### Scenario: Answer in the daily meeting
- **WHEN** the daily meeting gives the only answer that a blocked task needed
- **THEN** the answer is in the task and the task is in To Do, and nobody starts it during the meeting

### Requirement: Confirmed criteria
Before the pull request, Claude SHALL mark in the task the acceptance criteria that a reviewer confirmed, and only those.
The pull request SHALL name the ones that the review could not confirm.

#### Scenario: Criteria confirmed by the review
- **WHEN** the review of a task finds its three criteria present
- **THEN** the three are marked in the board before the merge

#### Scenario: Criterion that only a person can check
- **WHEN** a criterion asks that a person tries the change, and nobody did
- **THEN** it stays without a mark and the pull request says so

#### Scenario: Change without a review
- **WHEN** a person decides that a task goes without a review
- **THEN** its criteria stay without a mark

### Requirement: Done after the merge
A task SHALL move to Done when Guild detects that its pull request was merged, and not before. An open pull request
stays In Progress. Guild SHALL look for it when a session starts, with `guild board sync` and after a merge that
Claude does.

#### Scenario: Merged by a person
- **WHEN** a person merges the pull request on GitHub and somebody opens a session
- **THEN** the task is Done

#### Scenario: Closed without a merge
- **WHEN** the pull request is closed without a merge
- **THEN** the task stays In Progress

#### Scenario: Started again
- **WHEN** a task whose earlier pull request was merged is started again
- **THEN** it stays In Progress until a later pull request is merged

#### Scenario: GitHub out of reach
- **WHEN** GitHub does not answer
- **THEN** no task changes and the person is told that the board may be old
