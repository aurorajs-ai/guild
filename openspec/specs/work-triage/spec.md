# work-triage Specification

## Purpose

Decides how much process a request deserves before any code changes, so that a typo costs nothing and an
architectural change is not improvised.

## Requirements

### Requirement: Clear request before its size
When a request has several readings that would lead to different changes, Claude SHALL ask before it
classifies the request, one question at a time.

#### Scenario: Ambiguous request
- **WHEN** a person asks to "improve the orders screen"
- **THEN** Claude asks what must improve and changes no file

#### Scenario: Clear request
- **WHEN** a person asks to correct a word in a title
- **THEN** Claude asks nothing about the intent

### Requirement: Size of each request
Claude SHALL classify each request that changes files as minor, medium or complex before the first change. The
examples of the profile SHALL guide the decision.

- **Minor**: a localized change that does not alter the design.
- **Medium**: several files inside the current architecture.
- **Complex**: a change of the architecture, several parts of the system, or a new flow, such as an action that
  changes data and did not exist.

#### Scenario: Doubt between two sizes
- **WHEN** a request fits two sizes
- **THEN** Claude chooses the larger one and says why

#### Scenario: Several repositories
- **WHEN** a request changes `back` and `front`
- **THEN** Claude gives one size to the whole request and makes one branch and one pull request in each

#### Scenario: Question without changes
- **WHEN** a person asks how something works
- **THEN** Claude answers without a size, a branch or a record

### Requirement: When the size is said
Claude SHALL say the size of a medium or complex request, and its reason, in one line before it changes anything.
For a minor request, Claude SHALL write them in the pull request.

#### Scenario: Medium request
- **WHEN** a person asks for a filter in a list
- **THEN** Claude says that the change is medium and why, and changes nothing until the person decides

#### Scenario: Minor request
- **WHEN** a person asks to correct a calculation in one function
- **THEN** Claude starts without waiting, and the pull request says that the change is minor and why

#### Scenario: The work grows
- **WHEN** a minor change turns out to need a new flow
- **THEN** Claude stops, says the new size and follows the steps of that size

### Requirement: Changes that need approval
Claude MUST NOT start a change that `architecture.needsApproval` of the profile covers until a person of the
project approves that change in the conversation. A recommendation of a reviewer or of another agent is not
an approval.

#### Scenario: New module
- **WHEN** the profile lists "new module" and a request needs one
- **THEN** Claude explains why it is needed and its consequences, asks, and waits

#### Scenario: Approval list without an answer
- **WHEN** the profile does not say which changes need approval
- **THEN** Claude says so, names the person responsible and asks the person before it changes the architecture

### Requirement: Own branch
Every request that changes versioned files SHALL go in its own branch and end in a pull request to the main
branch of the repository. Claude MUST NOT merge it without the yes that `work-merge` describes. The commands of
Guild that a person starts, such as `guild init`, `guild update` and `/guild-setup`, are not requests in this
sense.

#### Scenario: Correction of an open pull request
- **WHEN** the person asks to correct something in the pull request of the same request
- **THEN** Claude continues in its branch, repeats the affected steps and updates the record

#### Scenario: Minor change
- **WHEN** a person asks to correct a word
- **THEN** the change arrives in a pull request, without a specification
