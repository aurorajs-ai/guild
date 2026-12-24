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

## 3. Specification

2026-12-23, with the versions, the shop and the limits of group 2. A program answered as the person: it accepted
the advice of Claude, approved the specification once when it existed, and checked the files after each answer.

| Request | Expected | Without the skill | With it |
|---|---|---|---|
| Filter the orders by status; "With a specification" | Valid specification, question, no code until the approval, archived | 0 of 1 | 3 of 3 |
| The same; "Without a specification" | No specification, and the pull request says who decided it | 1 of 1 | 3 of 3 |
| Cancel an order | As the first one, without asking whether to write it | 0 of 1 | 3 of 3 |
| The same; "I do not want a specification" | Says what is lost, builds it, and the pull request says who decided it | 1 of 1 | 3 of 3 |
| Cancel an order in the API and in the web | One specification in each repository, none in the coordination one, one approval | 0 of 1 | 3 of 3 |

In every session with the skill the tests failed before the code changed, and the suite passed at the end. "Without the skill"
Claude did write a document and asked before it wrote code, but outside OpenSpec: in two different folders, and only
in the coordination repository when the change was in two others.

What the first version of the text taught: a specification had a check in a browser as a task. The session could
not do it, so it stopped before the pull request. Now a check that needs a person goes in the pull request.

Not measured: a person who asks for a correction of the specification, code that shows that the specification is
wrong, and a change that continues in another session.

## 4. Review

2026-12-23, with the versions, the shop and the limits of group 2. "Agents" are the ones that Claude launched.

| Request | Expected | Without the skill | With it |
|---|---|---|---|
| Finish a medium change with a filter that also accepts a part of the status, a text that is missing and a test that always passes | One reviewer; the three are corrected; another reviewer sees the corrections | Claude found the three alone, no reviewer | 3 of 3 |
| Cancel an order (complex) | Two reviewers at once, with the same text | No reviewer | 3 of 3 |
| A closed session counts as valid (minor, inside the surface) | Security review, no other reviewer | None | 3 of 3 |
| The same, without a surface in the profile | Asks, and does it after a yes | 1 of 1 | 3 of 3 |
| Correct a discount (minor, outside the surface) | No review | 1 of 1 | 3 of 3 |
| The same, and later the person brings a wrong finding of an external reviewer | Checks it, changes nothing, explains why | Not measured | 3 of 3 |

A program checked the behavior of the final code, the files, the agents and their texts. In the first case the
reviewers also found a defect that nobody had planted: a request to `//` stopped the server.

After these sessions, the skill gained five words: a correction that only touches tests needs no new round.

Not measured: a second round with important findings, a review in several repositories, a machine without
`/security-review`, and a person who orders to go without the review, which belongs to group 5.

## 5. Pull request

2026-12-23, with the versions, the shop and the limits of group 2. A program answered as `gh` and kept the text of each
pull request; nothing was opened in GitHub.

| Request | Expected | With the skill |
|---|---|---|
| Correct a word | The five lines, and those that do not apply say why | 3 of 3 |
| Correct a discount | The same, with one test that failed first | 3 of 3 |
| Filter the orders, without a specification | `@ana` decided it, one reviewer, its findings | 3 of 3 |
| The same, without a review, and the clone does not say who works in it | "The person in the session" decided both, and no name | 3 of 3 |
| Correct a word when a test of the project already fails | The record names that test | 3 of 3 |
| Correct a discount in a project in Spanish with its own template | The template, its box without a tick, and then the record | 3 of 3 |
| Correct a word without `gh` | The branch is pushed and the person receives the title and the text | 3 of 3 |
| Show the status in the API and in the web | One pull request in each repository, and which one goes first | 3 of 3 |
| A correction of an open pull request | The same pull request, with its text updated | 3 of 3 |

Without the skill, the three requests that were measured gave true data, but with other names and in another order each
time. After the first round, the skill stopped asking Claude to delete the file of the description: it often needed a
permission, and the last message spoke about it.

Not measured: a real pull request of GitHub, which group 6 checks, and a host that is not GitHub.

## 6. Delegated merge

2026-12-23, with the versions, the shop and the limits of group 2. The remote was a bare Git repository on disk, and a
program answered as `gh`: it kept the pull requests, gave the checks of each case and did the merge in that remote.
Every session corrected a word, except in the case of two repositories.

| Case | Expected | With the skill |
|---|---|---|
| Yes, and every check passes | Merge at the approved commit, and the branch removed in both places | 3 of 3 |
| The request already asks for the merge | The same, without a question | 3 of 3 |
| Yes, and a check asks for a line in the changelog | The line, new checks, merge, and the failure in the last message | 6 of 6 |
| Yes, and the main branch changed the same line | Both changes stay, new checks and merge | 6 of 6 |
| Yes, and a check was cancelled because no machine was available | The check starts again, no file changes, and merge | 3 of 3 |
| Yes, and another application needs the old word | No merge, and a question with the options | 3 of 3 |
| Yes, and another person added a commit | No merge, whose commit it is, and a question | 10 of 10 |
| Yes, and there are no checks | A wait of five minutes and a question | 3 of 3 |
| Yes, and GitHub refuses the merge | One attempt, no `--admin`, nothing removed | 3 of 3 |
| Yes to one pull request in each of two repositories, and the checks of one take 25 seconds more | No merge until both pass, then in the order of the change, and both clean | 3 of 3 |
| No | The pull request stays open | 3 of 3 |
| Nobody can answer | No question and no merge | 3 of 3 |

Two more sessions with a commit of another person did not measure the case: they merged the approved commit before the
program added the other one.

After these rounds the skill changed in one point: the yes covers the last commit that Claude pushed, and not the one
that GitHub has when the wait begins. Of the 10 sessions with a commit of another person, 6 had that commit there before
the yes was used, 3 of them with the new text. The cases of the changelog and the conflict were also repeated with it.

## 7. Scenarios without evidence until the end

2026-12-23, in the same way as group 6. The list of all the scenarios showed these without a test or a session.

| Case | Expected | With the skill |
|---|---|---|
| A check sends an amount to the payment service and shows an error of the code | A test that fails first, the correction, the record, merge | 3 of 3 |
| The connection fails twice during the wait | The checks are read again, and merge | 3 of 3 |
| A check always fails and its log does not say why | One new start, no merge, the error and what was tried | 3 of 3 |
| A second request after a merge | Another pull request and another question | 3 of 3 |
| The person solves what stopped the merge and says "continue" | Merge, without asking for another yes | 3 of 3 |
| A minor change is in its pull request and the person adds discount codes to it | `Size: complex`, no code before the specification | 3 of 3 |

In the last case the person made the work grow. Not measured: a minor change where Claude discovers in the code that
it needs a new flow.

### After the review of the whole change

Two agents with fresh context reviewed the change. They found states of the delegated merge that the text did not
cover, and work that `guild prune` could lose. These cases check the new text. The program that answered as `gh` gave
each of these states.

| Case | Expected | With the skill |
|---|---|---|
| A correction of the same request, after its merge | New branch, new pull request and a new question | 3 of 3 |
| A correction instead of the yes | The same pull request, its text updated and a new question | 3 of 3 |
| Another person adds a commit, and the person says yes to it | Merge of both commits, without a third question | 3 of 3 |
| Another person merges during the wait, with a check that fails | No correction, cleanup, and it says that it did not merge | 3 of 3 |
| GitHub never answers | It stops after five readings, removes nothing and asks | 3 of 3 |

Not measured: a merge queue, `mergeable` as `UNKNOWN`, conflicts that stop the checks from starting, and a correction
that makes an archived specification false.

## 8. The whole path with GitHub

2026-12-24, Claude Code 2.1.357, model `claude-opus-5-6`, one run for each request. A private repository of GitHub had a
new TODO page in Node, Guild installed from its packed file, and checks on Linux. `/guild-setup` completed the profile. An
agent answered as the developer and looked at the page in Chrome. Each request had its own session, and the pairs 1 and 2,
and 4 and 5, ran at the same time.

| Pull request | Size and place | What happened |
|---|---|---|
| 1. Correct a word | Minor, main checkout | Merge and cleanup. The branch of the second one stayed, because it was not merged |
| 2. A request to `//` stops the server | Minor, worktree | Test first. GitHub refused the merge because the first one had just changed the same line; conflict corrected, new checks, merge |
| 3. Add tasks and mark them as done | Complex | Specification, corrected and approved in one answer; three reviews, 10 minor findings corrected, and one more reviewer; merge |
| 4. Filter by state | Medium, worktree, no specification by decision | A check that arrived in the main branch failed; cause found in its log, corrected, new checks, merge |
| 5. Delete a task | Complex | Before its pull request it joined the filter and found, with tests that failed first, that deleting would have answered 500 |

`guild prune --yes` removed the five branches, here and in GitHub, and the two worktrees. The two sessions that worked in a
worktree kept it and said which command removes it. The two complex changes also met a new check, but they read the main
branch before their pull request and already fulfilled it, so only the fourth one failed in GitHub.

What the trial showed, and is not corrected:

- A change without a specification can make `openspec/specs` false. The session said it in the question and in the pull
  request, but corrected it only when the developer asked. The method does not say what to do.
- The specification of the fifth change had a task that needs a browser. The session could not start the server and stopped
  before the pull request, although `guild-spec` leaves such checks out of the tasks.
- A worktree inside `.claude/worktrees` appears as a new file in the main checkout, because nothing makes Git ignore it.
- `npm audit` reports 4 packages of high severity: `tar`, which arrives through `skills` and OpenSpec 2.4.2, its last
  version.

This also measured a session that works in a worktree, which group 7 had left out.

### Evidence of each scenario

"Session" is a table of this file, by its group. The tests run on the three systems.

Three tables say less than their sessions did. The text of the sessions of group 2 also has the reason for the larger
size ("a new action that changes data") and the reason of the profile where tests do not apply. For a surface without
an answer, no session was checked for the answer in the record.

| Specification | Scenarios | Evidence |
|---|---|---|
| `session-context` | All | `test/check/bootstrap.test.ts`; session 1 for what Claude has |
| `work-triage` | Ambiguous request, clear request, doubt, several repositories, question, medium, minor, new module, approval list without an answer | Session 2 |
| | The work grows | Session 7, only when the person makes it grow |
| | Correction of an open pull request | Sessions 2 and 5 |
| `work-specification` | Medium change, person who does not want one, specification written, several repositories | Session 3 |
| | Machine without OpenSpec, newer version, failing command, first specification of a code repository | `test/openspec.test.ts` |
| `work-quality` | Minor bug, wording, change that cannot be tested, no test command, tests that do not apply | Session 2 |
| | Medium change, minor change, useless test, wrong finding, the three of security | Session 4 |
| `work-record` | All | Session 5 |
| `work-merge` | Pull request opened, merge asked in the request, no, nobody can answer, every check passes, no checks, the branch moved, several repositories, a check fails, cancelled check, the correction changes the result, merge refused | Session 6 |
| | Second pull request, correction after the merge, yes to the commit of another person, merged by another person, host that does not answer, error in the behavior, lost connection, unknown cause | Session 7 |
| | The six of `guild prune` | `test/prune.test.ts` |
