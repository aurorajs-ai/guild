## Purpose

Settles what a task must do before anybody builds it, so that its assignee starts without functional questions.

## ADDED Requirements

### Requirement: Content of a task
Every task that Claude creates SHALL say what is wanted and for whom, how to know that it is right, its size and
its open functional questions. Claude SHALL read the code and the accepted decisions before it writes the questions,
and MUST NOT ask what they already answer.

#### Scenario: New task
- **WHEN** a person asks for a task to filter the orders that are not paid, and an order can be partly paid
- **THEN** the task asks whether a partly paid order counts, and its size is recorded

#### Scenario: Technical question
- **WHEN** the only doubt is which component to use
- **THEN** it is not an open question of the task

### Requirement: Visible questions
Each open functional question SHALL be a question of Backlog.md in its task, so that both boards show it as pending.

#### Scenario: Question of a new task
- **WHEN** Claude writes a task with a functional doubt
- **THEN** the board shows the question among those that wait for an answer

#### Scenario: Last answer
- **WHEN** the last open question is answered
- **THEN** the task no longer waits for an answer

### Requirement: Decisions
When an answer is a rule for later tasks, Claude SHALL propose it as a decision linked to its question. A decision SHALL
be accepted only with the yes of a person. Claude SHALL link to a new task each accepted decision that applies to it. A
decision that changes MUST be replaced by another one that says so.

#### Scenario: Answer that is a rule
- **WHEN** the answer is that no price of the shop includes tax
- **THEN** Claude asks whether it is a rule for later tasks, unless the person already said it, and with a yes the
  decision is accepted

#### Scenario: Answer for one task
- **WHEN** the answer only applies to the screen of its task
- **THEN** it stays in the task and no decision is proposed

#### Scenario: Already decided
- **WHEN** an accepted decision answers the doubt of a new task
- **THEN** Claude does not ask it, and the task has a link to the decision

#### Scenario: The team changes its mind
- **WHEN** a person says that prices now include tax
- **THEN** a new decision is accepted and the earlier one is superseded by it

### Requirement: Order between tasks
When a task needs the result of another one, Claude SHALL record it as a dependency.

#### Scenario: Task that needs another one
- **WHEN** a person asks for a filter by due date and the task that adds the due date is not finished
- **THEN** the new task depends on it

### Requirement: Recorded answers
Each answer SHALL be written in the task with the person who gave it and the date. Claude MUST NOT write an answer that
nobody gave.

#### Scenario: Answer in the meeting
- **WHEN** the person says that Marta decided that partly paid orders count
- **THEN** the task says it, with Marta and the date, and the question is no longer open

#### Scenario: Answer that opens another question
- **WHEN** an answer leaves a case undecided
- **THEN** Claude asks about it, and if nobody knows it stays as an open question

#### Scenario: Nobody knows
- **WHEN** the team cannot answer
- **THEN** the question stays open, with the person who must find out if somebody was named

#### Scenario: Question of another person
- **WHEN** Marta must answer a question and the person says "do what you recommend"
- **THEN** the question stays open and Claude says that it waits for Marta

### Requirement: Daily meeting
When a person asks for the daily meeting, Claude SHALL give the state of the tasks in progress and blocked, and then
go one by one through the open questions, grouped by assignee, the proposed decisions and the tasks without an assignee.
It SHALL share each answer and each assignment when it is given, and say which tasks wait for another one.

#### Scenario: Meeting
- **WHEN** the board has a task with a question and another without an assignee
- **THEN** Claude presents the question, writes the answer, asks who takes each task and assigns it

#### Scenario: Interrupted meeting
- **WHEN** the session ends after the first answer
- **THEN** that answer is already shared

#### Scenario: Questions of one person
- **WHEN** Ana asks which doubts her tasks have
- **THEN** Claude gives only the open questions of the tasks of Ana

#### Scenario: Task that waits
- **WHEN** a task without an assignee depends on an unfinished one
- **THEN** Claude says it before it asks who takes the task

#### Scenario: Person outside the team
- **WHEN** a task is assigned to somebody who is not in the team of the profile
- **THEN** Claude does not assign it and names the people of the team

#### Scenario: Nothing to decide
- **WHEN** there is no open question or proposed decision and all the tasks have an assignee
- **THEN** Claude gives the state and says that nothing is left to decide
