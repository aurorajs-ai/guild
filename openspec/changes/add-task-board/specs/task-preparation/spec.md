## Purpose

Settles what a task must do before anybody builds it, so that its assignee starts without functional questions.

## ADDED Requirements

### Requirement: Content of a task
Every task that Claude creates SHALL say what is wanted and for whom, how to know that it is right, its size and
its open functional questions. Claude SHALL read the code before it writes the questions, and MUST NOT ask what
the project already answers.

#### Scenario: New task
- **WHEN** a person asks for a task to filter the orders that are not paid, and an order can be partly paid
- **THEN** the task asks whether a partly paid order counts, and its size is recorded

#### Scenario: Technical question
- **WHEN** the only doubt is which component to use
- **THEN** it is not an open question of the task

### Requirement: Visible questions
A task with an open functional question SHALL have the label `open-questions`, and only then.

#### Scenario: Last answer
- **WHEN** the last open question is answered
- **THEN** the label is removed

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

### Requirement: Daily meeting
When a person asks for the daily meeting, Claude SHALL give the state of the tasks in progress and blocked, and then
go one by one through those with open questions and those without an assignee. It SHALL share each answer and each
assignment when it is given.

#### Scenario: Meeting
- **WHEN** the board has a task with a question and another without an assignee
- **THEN** Claude presents the question, writes the answer, asks who takes each task and assigns it

#### Scenario: Interrupted meeting
- **WHEN** the session ends after the first answer
- **THEN** that answer is already shared

#### Scenario: Person outside the team
- **WHEN** a task is assigned to somebody who is not in the team of the profile
- **THEN** Claude does not assign it and names the people of the team

#### Scenario: Nothing to decide
- **WHEN** no task has a question and all of them have an assignee
- **THEN** Claude gives the state and says that nothing is left to decide
