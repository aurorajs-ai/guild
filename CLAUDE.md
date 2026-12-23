# Aurora Guild

An installable, technology-agnostic development method for teams that build software with Claude Code.
Read `docs/vision.md` first: it holds the decisions and their reasons. Work in progress lives in
`openspec/changes/`.

## Communication

- Reply in Spanish. Write code, comments, documents, commits and pull requests in English.
- Conclusion first, short answers. Define an uncommon term the first time it appears.
- Ask one question at a time, with a recommendation, and wait for the answer.
- State as fact only what you measured. Say what is not tested.

## Way of working

- Every change goes on its own branch in a Git worktree under `.claude/worktrees/` and ends in a pull
  request to `main`. The owner decides the merge.
- Each time you open a pull request, ask the owner whether you should merge it and clean up. A yes covers that
  pull request at its current commit: watch its checks in the background, merge with
  `--match-head-commit` only if all of them pass, and then remove its worktree and its branches. If a check
  fails or there is a conflict, correct it with the same steps as any other change, push and watch again until
  it merges: the yes also covers your corrections. Stop and ask only when the decision is of the owner, such as
  a correction that changes what the pull request delivers or weakens a check, or when you cannot find or correct
  the cause. After the merge, report each failure, its cause and its correction.
- Write the failing test first, see it fail, then write the code.
- Tick a task in `tasks.md` only when its verification passed, on the three systems if it says so.
- Build for a present need. A case that nobody has met is not a reason to add code.
- Use Conventional Commits.
- Do not publish to npm, change the visibility of the repository or merge without explicit permission.

## Product constraints

- No knowledge of a technology, a client or Aurora Catalyst in the method. It belongs in the profile of
  each project.
- macOS, Linux and native Windows. No Bash scripts and no symbolic links created by Guild.
- Each installed file has one owner, Guild or the project. In shared files Guild changes only its own
  entries.
- Code from Catalyst (`../catalyst` beside the main checkout) enters piece by piece, with its tests, and
  only if it makes sense without Catalyst.

## Commands

- `npm ci`: install dependencies.
- `npm test`: build and run the tests.
- `npm run test:packed`: follow the complete path from the packed file; it needs `claude` and the network.
- `npm run typecheck`: check types, tests included.
- `openspec validate <change> --strict`: validate a change.
