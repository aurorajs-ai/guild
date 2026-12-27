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
