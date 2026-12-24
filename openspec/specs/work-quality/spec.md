# work-quality Specification

## Purpose

Makes sure that a change does what was asked, breaks nothing and is judged by someone who did not write it.

## Requirements

### Requirement: Test first when the behavior changes
Every change of the behavior of hand-written code SHALL start with a test that fails for the expected reason,
whatever its size. When the change corrects an error, that test SHALL reproduce it. Text, translations,
documentation, comments, formatting, purely visual changes and generated files need no test.

#### Scenario: Minor bug
- **WHEN** a minor change corrects a wrong calculation
- **THEN** a test reproduces the error and fails before the correction

#### Scenario: Wording
- **WHEN** a change only corrects a label
- **THEN** no test is written

#### Scenario: Change that cannot be tested reasonably
- **WHEN** no reasonable test exists for a change of behavior
- **THEN** Claude writes no empty test and the pull request gives the reason

#### Scenario: No test command
- **WHEN** the profile has no test command for the repository
- **THEN** Claude names the person responsible and does not start the change of behavior

#### Scenario: Repository where tests do not apply
- **WHEN** the profile says that the test command does not apply
- **THEN** the work continues and the record gives the reason of the profile

### Requirement: Review with fresh context
Before the pull request, a medium change SHALL be reviewed by one agent and a complex change by two agents
that do not see each other's result. A reviewer SHALL receive the original request or the specification, the
difference and the relevant profile values, but not the conversation, and MUST NOT change files.

#### Scenario: Medium change
- **WHEN** a medium change is finished
- **THEN** one reviewer reports its defects and says, for each thing that was asked, whether it is present

#### Scenario: Minor change
- **WHEN** a minor change is finished and does not touch the security surface
- **THEN** no reviewer runs

#### Scenario: Useless test
- **WHEN** a new test would pass although the behavior were broken
- **THEN** the review reports it as a finding

### Requirement: Checked findings
Claude SHALL check each important finding against the code before it changes anything, and record the ones
that were wrong. After a correction of the code, one reviewer SHALL review the corrected part. After two rounds with
true important findings, Claude SHALL ask the person how to continue.

#### Scenario: Wrong finding
- **WHEN** a finding does not hold in the code
- **THEN** nothing is changed for it and the record counts it as discarded

### Requirement: Security review
A change that touches the security surface of the profile SHALL have a security review, whatever its size,
and its confirmed findings SHALL be corrected before the pull request.

#### Scenario: Minor change in authentication
- **WHEN** the surface includes authentication and a minor change touches it
- **THEN** the security review runs

#### Scenario: Surface without an answer
- **WHEN** the profile does not say which parts are the security surface
- **THEN** Claude asks the person whether the change needs the review and records the answer

#### Scenario: Change outside the surface
- **WHEN** a change does not touch the surface
- **THEN** the security review does not run and the record says so
