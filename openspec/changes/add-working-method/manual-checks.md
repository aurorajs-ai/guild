# Manual checks

Checks that need a real session with a model. All of them were run on macOS.

## 1. Data for the method

2026-12-23, Claude Code 2.1.357, model `claude-opus-5-6`, one run for each case. Each session started in the code
repository `back` of a project with a coordination repository. Claude had to answer, without tools, with the
values that it already had.

| Length of the context | What Claude had |
|---|---|
| 747 characters | Every value: example, test command, branch, security surface and developer |
| 9,333 characters | Every value, with the end of the long example |
| The values needed more than 10,000 | No value of the profile, and the path of the file |

Not measured: what Claude does by itself with the path in the third case, and a session after a compaction.
