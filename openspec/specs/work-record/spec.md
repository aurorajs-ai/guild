# work-record Specification

## Purpose

Shows the person who merges how a change was made and what was skipped, without reading the session.

## Requirements

### Requirement: Record in the pull request
The description of every pull request that Claude opens SHALL contain a record with the same five lines in the
same order: size, specification, tests, review and security. Each line gives a result or the reason why the
step does not apply.

#### Scenario: Medium change
- **WHEN** Claude opens the pull request of a medium change without a specification
- **THEN** the record gives the size and its reason, who chose to go without a specification, the tests that
  failed first, the findings that were corrected and discarded, and the security result

#### Scenario: Minor change
- **WHEN** Claude opens the pull request of a text correction
- **THEN** the record has the five lines, and those that do not apply say why

#### Scenario: Template of the project
- **WHEN** the repository has its own pull request template
- **THEN** the template is respected and the record is added to it

### Requirement: Honest record
Claude SHALL record only steps that happened in the work of that change. A step that was skipped, failed or
could not be checked MUST say so.

#### Scenario: Skipped review
- **WHEN** the person orders the pull request without the review
- **THEN** the record says that there was no review and who decided it

#### Scenario: Person without identity
- **WHEN** the clone does not say who works in it
- **THEN** the record says "the person in the session" and names nobody

#### Scenario: Failing tests
- **WHEN** some test of the repository fails and the failure is not solved
- **THEN** the record names the failure

### Requirement: Language of the record
The names of the five lines SHALL be fixed and in English, so that a program can find them. Their content SHALL
be in the language of the project.

#### Scenario: Project in Spanish
- **WHEN** `project.language` is `es`
- **THEN** the names of the lines are in English and their content in Spanish
