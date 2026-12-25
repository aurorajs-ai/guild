## MODIFIED Requirements

### Requirement: Record in the pull request
The description of every pull request that Claude opens SHALL contain a record with the same six lines in the
same order: task, size, specification, tests, review and security. Each line gives a result or the reason why the
step does not apply.

#### Scenario: Medium change
- **WHEN** Claude opens the pull request of a medium change without a specification
- **THEN** the record gives the task, the size and its reason, who chose to go without a specification, the tests that
  failed first, the findings that were corrected and discarded, and the security result

#### Scenario: Minor change
- **WHEN** Claude opens the pull request of a text correction
- **THEN** the record has the six lines, and those that do not apply say why

#### Scenario: Template of the project
- **WHEN** the repository has its own pull request template
- **THEN** the template is respected and the record is added to it

### Requirement: Language of the record
The names of the six lines SHALL be fixed and in English, so that a program can find them. Their content SHALL
be in the language of the project.

#### Scenario: Project in Spanish
- **WHEN** `project.language` is `es`
- **THEN** the names of the lines are in English and their content in Spanish
