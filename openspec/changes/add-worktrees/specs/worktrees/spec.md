# Spec Delta

## Purpose

Gives each change its own folder, ready to build, test and start, so that several people and agents can work on one
clone at the same time without touching the work of each other.

## ADDED Requirements

### Requirement: Every change in a worktree
Claude SHALL make every change to versioned files in a worktree of its branch, whatever the size of the change, and
MUST create it before the first change without asking. The main checkout SHALL stay in the main branch.

#### Scenario: Minor change
- **WHEN** a person asks to correct a word
- **THEN** Claude makes the change in a worktree, and the main checkout has no change and is still in the main branch

#### Scenario: Two sessions
- **WHEN** two sessions of one clone work on T-12 and T-13 at the same time
- **THEN** each one has its folder and its branch, and neither sees the files of the other

#### Scenario: Unfinished work in the main checkout
- **WHEN** the main checkout has changes of a person that are not in a commit
- **THEN** Claude works in the worktree and leaves those changes as they are

### Requirement: Creation of a worktree
`guild worktree add <branch>` SHALL create the worktree under `.claude/worktrees/` from the last remote version of the
main branch, and print its folder. If the branch or its worktree already exists, it SHALL use it and MUST NOT lose any
of its work.

#### Scenario: New branch
- **WHEN** the command runs with `task/t-12` and the local main branch is old
- **THEN** the worktree starts from the last commit of the remote

#### Scenario: Work that continues
- **WHEN** the command runs again for a branch that has commits and a worktree with changes
- **THEN** it prints the same folder, and the commits and the changes are still there

#### Scenario: Without a connection
- **WHEN** the remote cannot be reached
- **THEN** the command creates nothing, says why and ends with an error code

### Requirement: Local files
A new worktree SHALL receive a copy of the files of the main checkout that `.worktreeinclude` names and that Git
ignores. Guild MUST NOT print the content of those files, and MUST NOT copy a file that Git would add to a commit.

#### Scenario: Configuration that Git ignores
- **WHEN** `.worktreeinclude` names a local configuration file that Git ignores
- **THEN** the new worktree has a copy of it

#### Scenario: File that Git does not ignore
- **WHEN** `.worktreeinclude` names a file that Git does not ignore
- **THEN** it is not copied, and the command says it

### Requirement: Prepared worktree
After the copy, the command SHALL run the preparation command of the profile in the worktree. If it fails, the command
SHALL show its output, keep the worktree and end with an error code, and the next run SHALL try it again.

#### Scenario: Project that installs its dependencies
- **WHEN** the preparation command ends correctly
- **THEN** the test command of the profile runs in the worktree

#### Scenario: Project that needs no preparation
- **WHEN** the profile says that the preparation does not apply
- **THEN** the worktree is ready without running anything

#### Scenario: Preparation that fails
- **WHEN** the preparation command ends with an error
- **THEN** Claude sees the output and starts no change of code, except the correction that a person asks for

### Requirement: Own ports
Each worktree SHALL have its own number for each port of the profile. Two checkouts of one clone MUST NOT share a port,
and a worktree SHALL keep its ports until it is removed. The main checkout uses the ports of the profile.

#### Scenario: Two worktrees
- **WHEN** a project with two ports has the main checkout and three worktrees
- **THEN** the eight numbers are different

#### Scenario: Consecutive ports
- **WHEN** the profile has the ports 3000 and 3001
- **THEN** no worktree receives 3001 for the first one

### Requirement: Start of the application
`guild start` SHALL run the start command of the profile in the checkout where it runs, with the ports of that checkout,
and print them. The command SHALL receive each port as an environment variable and in the places where it names it, on
the three systems, and a number that identifies the checkout.

#### Scenario: Port as an argument
- **WHEN** the start command has `--port {WEB_PORT}` and the worktree has 4203 for it
- **THEN** the program receives `--port 4203`

#### Scenario: Main checkout and worktree at the same time
- **WHEN** the application runs in the main checkout and in a worktree
- **THEN** both answer, each one in its ports

#### Scenario: Repository without an application
- **WHEN** the profile says that the start command does not apply
- **THEN** the command says it, with the reason of the profile

### Requirement: Proof of the preparation
`guild worktree try` SHALL create a temporary worktree as `guild worktree add` does, run the tests, start the application
and wait until every port answers. It SHALL say the result of each step, stop what it started and remove the worktree,
also when a step fails.

#### Scenario: Local file that is missing
- **WHEN** the application does not start because it needs a file that Git ignores and `.worktreeinclude` does not name
- **THEN** the command shows the output of the application, and says that the start failed

#### Scenario: Port that is fixed in the code
- **WHEN** the application starts but does not use the port that it received
- **THEN** the command says which port did not answer

#### Scenario: Nothing left behind
- **WHEN** the command ends, also with an error or because the person interrupts it
- **THEN** no process, worktree or branch of the trial remains

### Requirement: Current main checkout
When Guild receives the remote main branch, it SHALL move the main checkout to it if that checkout is in the main branch
and no work can be lost. If it cannot, it MUST leave the checkout as it is.

#### Scenario: Task assigned by another person
- **WHEN** Ana assigns a task and Luis opens a session
- **THEN** the files of the main checkout of Luis have the assignee

#### Scenario: Changes of a person
- **WHEN** the main checkout has a change in a file that also changed in the remote
- **THEN** the checkout stays as it was, and the session says that it is not current

#### Scenario: Main checkout in another branch
- **WHEN** the main checkout is in a branch of a person
- **THEN** Guild does not move it, and the session says that the main checkout is not in the main branch
