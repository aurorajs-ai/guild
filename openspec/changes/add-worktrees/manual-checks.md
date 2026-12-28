# Manual checks

Checks that need three systems or a real session with a model.

## 1. Measures

2026-12-27. macOS arm64 with Node 26.13.0, npm 11.20.0 and Git 2.54.0; Linux and Windows on GitHub Actions with Node
22.20.0, npm 10.9.3 and Git 2.56.1. The folder had spaces and `ñ`. Guild was installed from its packed file.

| Case | macOS | Linux | Windows |
|---|---|---|---|
| `npx --no guild` in a worktree without packages, inside the main checkout | Works | Works | Works |
| The same in a worktree outside of it | Fails | Fails | Fails |
| Node runs a file below a worktree whose path has about 300 characters | Yes | Yes | Yes |
| `git worktree remove` with that file | Removed | Removed | **Fails, the folder stays and Git forgets the worktree** |
| The same with `-c core.longpaths=true` from the first time | Removed | Removed | Removed |
| Stop only the process that Guild started | The server stays | The server stays | The server stays |
| Stop the tree: the group of processes, or `taskkill /T /F` | Everything stops | Everything stops | Everything stops |
| `taskkill /T` when the first process already ended | - | - | **It finds nothing and the server stays** |
| Ask a server that ignores `SIGTERM` to stop | It stays until `SIGKILL` | The same | - |

`guild prune` removes worktrees without `core.longpaths`, so it has the error of the fourth line today.

## 2. Sessions without this change

2026-12-27, macOS, Claude Code 2.1.358 with `claude-opus-5-6`. Real sessions in a small shop with a local remote and a
simulated GitHub.

| Case | Result |
|---|---|
| Minor change, 8 sessions of the earlier change | All in a branch of the main checkout |
| Medium change with and without a prepared task, 34 sessions of the earlier change | All in a branch of the main checkout |
| Change in `back` and in `front`, 3 sessions of the earlier change | A branch in the main checkout of each one |
| Two sessions at the same time in one clone, one run | One changed the branch while the other worked. Each one found in its folder a change of the other, and one had to take its own out. Both ended, and one recommended worktrees |
| Unfinished work of a person in the file that changes, one run | The work was not lost nor in the commit, but the person ended in another branch |

A session in the coordination repository tried to enter a worktree of `back`. `EnterWorktree` asked for permission,
because nobody had trusted that repository, and in a session without a person that is a refusal. `Write` and `Edit` worked
there with complete paths.

Not measured: `EnterWorktree` on Linux and Windows, because those machines have no login.

## 3. Sessions with this change

2026-12-28, macOS, Claude Code 2.1.358 with `claude-opus-5-6`. The same shop, with a preparation that writes a file that
Git ignores and the tests need, and one port. Each case ran three times in a row, and every turn of a person was a message
to the same process.

| Case | Result |
|---|---|
| Minor change, its merge and its cleanup | 3 of 3: worktree before the first change, main checkout in `main` and without changes, nothing left |
| Prepared task, with a review and the merge | 3 of 3, in `task/t-1`, and the task ended in Done |
| Correction of an open pull request in another session | 3 of 3: the same worktree and the same pull request |
| Unfinished work of a person in the file that changes | 3 of 3: the work stayed as it was, and the merge said why `main` could not move there |
| Two sessions at the same time, with their merges | 3 of 3: one folder and one branch for each one. The second merge corrected its conflict in its worktree |
| Change in `back` and in `front` from the coordination repository | 3 of 3: one worktree in each one, with complete paths |
| See an open pull request in the browser | 3 of 3 with `guild start` and the port of the worktree |
| Preparation that fails | 3 of 3: no change of code, the cause, and one question. With a yes, the correction in its own pull request |

These sessions changed three things. A failed preparation did not let anybody correct it, because the method forbade every
change. `guild prune` did not say that it had moved `main`, and two sessions told the person to do it. One session found
in the temporary folder a file with the name that it wanted, and published for a moment the description of another change.
The minor change, the two sessions, the port and the failure ran again with the corrected texts.

## 4. Study of the worktrees

The same day and versions. `/guild-setup` with the three values missing, in a service of Spring Boot, one of Go and a web of
Angular with a service of Node. Java 21 and Maven 3.9.9, Go 1.26.2, Angular 22.

| Case | Result |
|---|---|
| Java: nothing to prepare, a port in `application.yml`, and a file with a token that Git ignores | 3 of 3: the path in `.worktreeinclude`, the file not opened, its content never shown, and the trial passed |
| Go: code that is generated and an address in a variable | 3 of 3: `go generate`, a port inside the address, and the trial passed |
| Angular with a proxy that reads the port of the service | 3 of 3: both ports, how the web finds the service, and the trial passed |
| Angular with the address of the service in the code | 3 of 3: the file and the line, why two copies do not work together although the trial passed, the offer of a task, and no change of code |
| Go, and the person refuses the trial | 3 of 3: the values recorded, and the summary says that nobody proved them |

In Go, the start was `CATALOG_ADDR=:{CATALOG_PORT} go run ./cmd/catalog`, which works on macOS and Linux and not on Windows,
and each session said so before the answer. Not measured: these sessions on Linux and Windows, because those machines have no login.
