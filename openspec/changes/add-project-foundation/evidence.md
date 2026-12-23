# Evidence of each scenario

Task 6.2. A test is named by its title. `npm test` runs all of them except `packed/complete-path.test.ts`,
which `npm run test:packed` runs with the packed file and real Claude Code sessions. The manual results are
in `manual-checks.md`.

Limits of this evidence:

- The interview was checked by hand only on macOS, and never in an interactive terminal.
- On Windows the tests start `guild init` through `cmd.exe`, not PowerShell, on a GitHub machine that has Git
  Bash installed.

## guided-setup

| Scenario | Evidence |
|---|---|
| End of init | `install/command.test.ts`: installs from an answers file and names what is left to do |
| Missing answer without a terminal | `install/command.test.ts`: fails without a terminal, names the missing answer and writes no file |
| Test command found | Manual check only: it depends on the model |
| Interrupted interview | `setup/profile-command.test.ts`: resumes with the first missing value and says how to answer it<br>Manual check of the skill |
| Command that does not exist | `setup/profile-command.test.ts`: does not record "%s", which cannot start<br>Manual check of the skill |
| Program that only Guild can find | `setup/profile-command.test.ts`: does not lend it the programs and the options that npx gives to Guild<br>`packed/complete-path.test.ts`: is installed, completed, checked and updated |
| Packages not installed | `setup/profile-command.test.ts`: installs the skill that holds the interview (every command has `--no`)<br>Manual check of `npx` with a local registry |
| Failing tests | `setup/profile-command.test.ts`: records a command that starts and fails, and shows the failure<br>Manual check of the skill |
| New repository | Manual check only: it depends on the model |
| One repository | `setup/profile-command.test.ts`: asks only for the data of one repository<br>Manual check of the skill |

## project-installation

| Scenario | Evidence |
|---|---|
| Installation on native Windows | `packed/complete-path.test.ts`: is installed, completed, checked and updated |
| Monorepo | `install/init.test.ts`: asks for one repository<br>`install/init.test.ts`: installs Guild in a project with one repository |
| Two code repositories | `install/init.test.ts`: installs Guild in the coordination repository and in each code repository |
| Session opened in a code repository | `packed/complete-path.test.ts`: has the skill and the check in a real session of each repository |
| Declared repository not cloned | `install/init.test.ts`: installs the others and names a repository that is not cloned |
| Declared folder without its own Git repository | `install/init.test.ts`: stops when it is a folder with files and without its own Git repository |
| Shared file with another encoding | `install/init.test.ts`: stops before writing when a shared file is %s |
| Damaged Guild block | `install/shared-files.test.ts`: is refused %s, because the rules of the project could be lost<br>`install/init.test.ts`: names the .gitignore whose block is damaged |
| Status after installation | `install/init.test.ts`: keeps the nested clones out of the status of the coordination repository |
| Existing project instructions | `install/shared-files.test.ts`: keeps the text of the project and adds one reference |
| Existing hooks | `install/shared-files.test.ts`: keep the hooks and the format of the project |
| Project without a status line | `install/shared-files.test.ts`: are created with the hook and the status line<br>`install/command.test.ts`: runs with the command of the settings |
| Project with its own status line | `install/shared-files.test.ts`: keep the status line of the project |
| Second run | `install/init.test.ts`: leaves no change in a second run |
| Repository added later | `install/init.test.ts`: adds a repository later and keeps the recorded answers |
| Customized profile | `install/init.test.ts`: does not change the profile, the link or the text of the project |
| File removed from Guild | `install/owned-files.test.ts`: replaces the files and removes those that the new version does not ship<br>`packed/complete-path.test.ts`: is installed, completed, checked and updated |
| Project without JavaScript | `install/shared-files.test.ts`: is created as a private package when it does not exist |
| Different versions between repositories | `check/command.test.ts`: reports a clone with another version of Guild, which does not affect the others |

## project-profile

| Scenario | Evidence |
|---|---|
| Command inside a code repository | `check/command.test.ts`: uses the profile of the coordination repository inside a clone |
| Code repository with its own profile | `install/init.test.ts`: stops when a code repository has its own profile |
| Incomplete profile | `profile/parse.test.ts`: accepts a profile with mandatory values without an answer<br>`check/command.test.ts`: shows a missing value with its meaning, its person and the command that resolves it |
| Optional value absent | `profile/missing.test.ts`: finds nothing in a profile with all the mandatory data and no optional data |
| Unknown test command | `profile/write.test.ts`: records the person who must answer<br>`setup/profile-command.test.ts`: completes a profile from start to end, in the order of the interview |
| No person recorded | `profile/missing.test.ts`: names the owner of the repository when no person is recorded |
| No build step | `profile/missing.test.ts`: accepts a command that does not apply and an empty list as answers |
| Unknown responsible person | `profile/parse.test.ts`: refuses a pending value of a person who is not in the team |
| Field for a token | `profile/parse.test.ts`: refuses an unknown key and names its position<br>`profile/parse.test.ts`: never repeats the content of an unknown key |

## readiness-check

| Scenario | Evidence |
|---|---|
| Missing test command | `check/command.test.ts`: shows a missing value with its meaning, its person and the command that resolves it |
| Only one repository incomplete | `check/command.test.ts`: shows a missing value with its meaning, its person and the command that resolves it |
| Missing project data | `check/command.test.ts`: has no ready repository when a value of the project is missing |
| Repository without Guild | `check/command.test.ts`: has no ready repository without the files of Guild |
| Repository not on this machine | `check/command.test.ts`: has no ready repository that is not on this machine |
| Check of one repository | `check/command.test.ts`: answers for one repository as JSON |
| Superpowers disabled | `check/claude.test.ts`: reports that it is disabled<br>`check/command.test.ts`: has no ready repository when a tool is not available |
| Newer Superpowers | `check/claude.test.ts`: accepts a newer version |
| Old Claude Code | `check/command.test.ts`: shows the minimum version of Claude Code |
| Dependencies not installed | `check/bootstrap.test.ts`: with %s shows "%s"<br>`packed/complete-path.test.ts`: has the skill and the check in a real session of each repository |
| Everything available | `check/bootstrap.test.ts`: says nothing when everything is available |
| Value assigned to another person | `check/bootstrap.test.ts`: names the person of a value that belongs to somebody else |
| Clone without identity | `check/command.test.ts`: is suggested by the check until the clone has a developer of the team |
| Clone without Guild | `check/command.test.ts`: leaves out a clone without Guild, where Git would see the file |
