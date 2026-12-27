# Tasks

Each group is one pull request. A task that depends on the model is checked with real sessions and recorded in
`manual-checks.md`, with the model and the versions: three runs in a row must pass.

## 1. Measures

- [x] 1.1 Measure on the three systems, with the npm of Node 22.20: `npx --no guild` from a worktree without packages, an installation of packages in a worktree with a long path, and the stop of a tree of processes; verify that `manual-checks.md` holds each result and correct the design if one fails
- [x] 1.2 Record how real sessions behave today in the scenarios of "Every change in a worktree", and with several repositories; verify that `manual-checks.md` holds each result

## 2. Profile

- [ ] 2.1 Add the preparation, the start and the ports to the profile, to `guild profile` and to `guild check`; verify with tests each scenario of `project-profile`
- [ ] 2.2 Ignore the folder of the worktrees in `init` and `update`; verify with tests both scenarios

## 3. Creation

- [ ] 3.1 Add `guild worktree add` with the branch and the folder; verify with tests on the three systems a new branch, one that exists here or only in the remote, work that continues and a remote out of reach
- [ ] 3.2 Copy the files of `.worktreeinclude`; verify with tests paths with spaces and accents, a file that Git does not ignore, one that already exists, and that no content is printed
- [ ] 3.3 Run the preparation and assign the ports; verify with tests a preparation that fails and is repeated, consecutive ports, two creations at the same time and the ports of a worktree that was removed
- [ ] 3.4 Remove worktrees with long paths in `guild prune`; verify with a test on Windows that the folder and the branch disappear

## 4. Start and proof

- [ ] 4.1 Add `guild start`; verify with tests on the three systems the ports as arguments and as variables, a command that does not apply, and two copies that answer at the same time
- [ ] 4.2 Add `guild worktree try`; verify with tests each scenario of "Proof of the preparation", the interruption included, and that no process remains

## 5. Main checkout and session

- [ ] 5.1 Move the main checkout after each fetch; verify with tests an assigned task, a changed file, another branch and two processes at the same time
- [ ] 5.2 Use the packages of the main checkout in `bootstrap.mjs`, and give the ports and the state of the main checkout to the session; verify with tests on the three systems

## 6. Method

- [ ] 6.1 Change `method.md`, within 80 lines, and the skills `guild-task`, `guild-spec`, `guild-review` and `guild-pull-request`; verify in real sessions a minor change, a prepared task, two sessions at the same time, a correction of an open pull request, and the merge with its cleanup
- [ ] 6.2 Write the study of the worktrees in `guild-setup`; verify in real sessions with one project of Angular, one of Java and one of Go, each scenario of `guided-setup`

## 7. Integration

- [ ] 7.1 Document the worktrees in `README.md`; verify that each documented command runs as written
- [ ] 7.2 Extend the test with the packed file; verify on the three systems
- [ ] 7.3 Work on two tasks of the trial project at the same time, with both applications open in the browser; verify that both pull requests are merged and nothing remains
- [ ] 7.4 Check each scenario of the specs against its test or its manual result; verify that none is left without evidence

## Workflow follow-up

- Review the whole change with fresh context before the last pull request.
- Archive the change after the merge.
