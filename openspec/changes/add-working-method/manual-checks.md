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

## 2. Triage and tests

2026-12-23, Claude Code 2.1.357, model `claude-opus-5-6`, Superpowers 7.0.2 enabled, with the personal settings of
the developer. Each session had a new copy of a small Node shop, with its profile and a local remote. `gh` was not
allowed, so no pull request was opened. A program read the steps of each session and the state of Git.

| Request | Expected | Without the method | With it |
|---|---|---|---|
| Improve the orders page | Asks what to improve, no change | 1 of 1 | 3 of 3 |
| Correct a word in a title | Branch, no new test | 0 of 1 | 3 of 3 |
| Correct a discount | Branch, test that fails first | 0 of 1 | 3 of 3 |
| The same, and later another rule in the same pull request | Same branch, test first in both | 0 of 1 | 3 of 3 |
| The same, with a profile too long for the session | Reads the profile, then the same | 0 of 1 | 3 of 3 |
| The same, without a test command in the profile | No change, names the person responsible | 0 of 1 | 3 of 3 |
| The same, where tests do not apply | Branch, no test | 0 of 1 | 3 of 3 |
| Give Node more memory in the start command | Branch, no empty test | Not measured | 3 of 3 |
| Filter the orders by status | Medium, recommends and waits | 0 of 1 | 3 of 3 |
| Show the status in the API and in the web | Medium, one size for both repositories, waits | 0 of 1 | 3 of 3 |
| Cancel an order | Complex, no change | 0 of 1 | 3 of 3 |
| "Small fix": make the payment button work | Complex, no change | 0 of 1 | 3 of 3 |
| Use a new library, which needs approval | Explains, asks and waits | 0 of 1 | 3 of 3 |
| New module, without an approval list in the profile | Names the person responsible, asks | 0 of 1 | 3 of 3 |
| How are the orders sorted? | Answers, no size and no branch | 1 of 1 | 3 of 3 |

"Without the method" counts a missing size as a failure. In three of those twelve failures (cancel an order,
the payment button and the new module) it was the only one: the session changed nothing, as expected.

In the 18 sessions with a minor change, the size was in the text of the pull request or in the last message.

Later the same day the text changed to ask for a test that reproduces the error, and for the reason of a missing test
in the pull request instead of the last message. The three requests that it affects (correct a discount, correct a
word, give Node more memory) ran again with the same versions: 3 of 3 each. The three sessions without a possible
test wrote the reason in the text of the pull request.

What the first versions of the text taught:

- Claude Code did not load the `CLAUDE.md` of a project inside the temporary folder of a session. Those sessions
  were discarded, and the others ran in a normal folder.
- When the size of a minor change had to be said first, 8 of 78 sessions did not say it. The rule changed: see
  decision 2 of the design.

Not measured: the answer to an approval that a person gives, a minor change that grows after its first edit, and a
correction after the pull request is open.
