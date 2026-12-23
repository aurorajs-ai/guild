# Design

## Context

See `proposal.md` for the motivation. The method is mostly text that Claude follows, so the decisions are about
where each text lives, which data it receives and what a program can guarantee. Measured on 2026-12-23 with
OpenSpec 2.4.2 on macOS:

- `openspec init --tools claude` installs its skills in the personal folder of the developer. With
  `--scope project` it writes them in `.agents/skills` and links them from `.claude/skills`.
- Those skills run `openspec` from the path. Guild fixes OpenSpec inside `node_modules`.
- `openspec new change`, `instructions`, `validate` and `archive` complete a change without `init`, without
  links and without files in the personal folder.
- In a repository without `openspec/`, cloned inside one that has it, `new change` writes in the outer one.
  With an own `openspec/changes` folder it writes in the right one.

From the Claude Code documentation: Claude can start `/security-review` with the Skill tool, and since 2.1.215
it no longer starts `/code-review` on its own.

## Goals / Non-Goals

**Goals:**

- The text that is always loaded stays short; the details load when they are needed.
- The person who merges sees what was skipped.
- What a program can do well, such as finding the values of the profile, does not depend on Claude.

**Non-Goals:**

- Blocking an edit or a pull request.
- Proving that the record is true.
- Creating worktrees. The dispatcher will need them; a person chooses.

## Decisions

### 1. Instructions with a record, not hooks that block

Chosen by the owner. A program cannot tell a typo from a new function, so a blocking hook would disturb trivial
changes and need maintenance on three systems. The merge is already a human decision, and what is missing at
that moment is information.

Alternatives: instructions alone, where a skipped step is invisible; and blocking hooks. If use shows that one
step is always skipped, a block for that step can be added.

### 2. One short text always loaded and three skills

| File | Content |
|---|---|
| `.guild/method.md` | Sizes and their table, clear request, approval, test first, own branch, and when to use each skill |
| `.claude/skills/guild-spec` | Write, approve, implement and archive a specification |
| `.claude/skills/guild-review` | Launch the reviewers, check the findings and repeat; holds the text of the reviewer |
| `.claude/skills/guild-pull-request` | Final verification, record and opening of the pull request |

`CLAUDE.md` already loads `method.md`, so it is limited to 80 lines. A single skill with everything was
rejected: Claude would load the review text to correct a word.

The table of the method:

| | Minor | Medium | Complex |
|---|---|---|---|
| Specification | No | Claude recommends, the person decides | Yes, unless the person orders otherwise |
| Test first | When the behavior changes | When the behavior changes | When the behavior changes |
| Reviewers | None | One | Two, independent |

The size of a minor change goes only in the pull request. In 78 real sessions Claude said the size of every medium
and complex change before it started, because a person must decide something there. In 8 minor changes it did the
work well and did not say the size first, and a more insistent text did not improve it. The person who merges
still sees the size before they decide.

### 3. Superpowers gives the discipline and Guild decides when

Several Superpowers skills start on their own and cover the same steps, so `method.md` says what to do
with each one that changes:

| Superpowers | With Guild |
|---|---|
| `test-driven-development` | Used when the behavior changes; not for the exceptions of the spec |
| `systematic-debugging`, `receiving-code-review`, `verification-before-completion` | Used as they are |
| `brainstorming` | Only for a complex change or when the person asks; its result goes to OpenSpec |
| `writing-plans`, `executing-plans`, `subagent-driven-development` | The tasks of OpenSpec take the place of the plan |
| `requesting-code-review` | Replaced by `guild-review` |
| `finishing-a-development-branch` | Replaced by `guild-pull-request` |
| `using-git-worktrees` | Only when the person asks |

### 4. The profile arrives with the session

`guild session-start` returns the message for the developer and the context for Claude as two separate texts,
and `bootstrap.mjs` puts them in `systemMessage` and `additionalContext`. The hook already runs in every kind of
start, compaction included, and already finds the profile from a code repository or a worktree.

Alternative: tell Claude to read the profile. Rejected, because it depends on Claude remembering it, and in a
code repository the file is in another place.

The context needs the packages of Guild in that checkout, because the bootstrap has no dependencies and cannot
read YAML. A missing tool does not remove it. The coordination repository is not in the list of repositories, so
its main branch is the default one of the remote and it has no commands; the profile does not change.

No value is shortened, because half an approval rule is worse than none. A test limits only the own text of
Guild. Claude Code replaces a text of more than 10,000 characters with a preview and does not ask Claude to read
the rest, so above that length Guild gives no value and names the file. The values keep the keys of the profile
and are written in YAML.

An agent that Claude launches does not receive this context, so `guild-review` puts the values in its request.

### 5. `guild openspec` instead of the OpenSpec skills

Their installation breaks two rules of Guild, no links and nothing in the personal folder, and they need a
global `openspec`. `guild-spec` uses the instructions that OpenSpec itself gives with `openspec instructions`, so
the format is not copied into Guild.

The command starts the `bin` file of the fixed package with the current Node, as the foundation design decided,
so it does not depend on how the package manager places the programs. Before it runs, it creates
`openspec/changes` in the current repository when it is absent and the arguments are `new change`. It turns off
the usage statistics of OpenSpec unless the developer has set the variable, because the project did not choose
to send them. It also turns off the search for a newer version, because Guild fixes it.

A project that already uses the OpenSpec skills keeps them. Guild does not remove files that it does not own.

### 6. Reviewers

The reviewer is a general agent that reads `reviewer.md`, a file beside the skill, so its instructions arrive
complete and use nothing of the main session. A separate agent file would need another kind of installed file. The two reviewers of a complex change receive the same request at the same time.

The security review is `/security-review` of Claude Code. Claude Code can ask for permission before it runs. If it
is not available, a reviewer does it with the security surface as its only subject, and the record says it.

### 7. Record

```markdown
## Guild

- **Size:** medium. Several files, no new architecture.
- **Specification:** none. @ana chose to go without it.
- **Tests:** 6 new, each one failed first. The whole suite passes.
- **Review:** 1 reviewer. 2 findings corrected, 1 discarded.
- **Security:** the change does not touch the surface.
```

`guild-pull-request` opens the pull request with `gh` when it is available. Otherwise it pushes the branch and
gives the person the text. `gh` does not become a required tool, because the person can open the pull request.

### 8. How the texts are proven

A test can prove that the files are installed, that their commands exist and that the context is right. Whether
Claude follows the method is checked with real sessions on small projects, one for each scenario that depends on
the model, before and after the texts. The results go to `manual-checks.md`, with the model and the version.

A scenario passes when three runs in a row pass with the default model of Claude Code and Superpowers enabled,
on macOS. A failure is corrected in the text and the three runs start again. These sessions use the account of
the person who runs them, and nothing is claimed about another model or system.

### 9. Several repositories

One size covers the whole request, because the risk is of the whole. Each repository has its own branch, record,
pull request and, when there is one, specification. The board will later represent them as subtasks.

### 10. The person decides the merge, and Claude can carry it out

Asked by the owner, who already uses it in Catalyst. The decision is still of a person: the yes is given for one
pull request, for the commit that it has at that moment and for the corrections that Claude adds to make it
pass. `guild-pull-request` asks after it opens the pull request, and `method.md` keeps one line: merge only with
that yes.

- Claude watches in the background, so the session stays free. It decides on what `gh pr checks` and
  `gh pr view` report, not on the exit code of the watch, because a lost connection also ends it.
- `gh pr merge --match-head-commit` makes GitHub refuse the merge when the branch has moved.
- A failed check or a conflict does not end the yes. Claude corrects it with the same steps as any other change
  and watches again, so the person does not have to come back for each failure. It reports everything after the
  merge. It asks only for what a person must decide, so that a correction never changes what they accepted.
- The merge uses a merge commit, or the method that the repository allows when it does not allow that one.
- With several repositories there is one question for the pull requests of the request, and none is merged until
  all of them can be, so that one half does not reach the main branch alone.
- Without `gh` there is no offer.

The automatic merge of GitHub was rejected: the repository must have it enabled, it does not cover a repository
without required checks, and nobody cleans up or reports the error.

### 11. `guild prune` instead of Git commands in the text

It deletes, so its conditions are code with tests on the three systems and not something that Claude remembers.
It removes a local branch, its worktree under `.claude/worktrees` and its remote branch only when the pull request
was merged and the commit is the same. Without `--yes` it only prints the list.

It covers every merged branch of the repository and not only the last one, as in Catalyst, because the ones that a
person merged also stay behind. `guild` works in one repository each time: the one of the current folder.

Claude normally works in a branch of the main checkout, which Git cannot delete while it is in use. Claude changes
to the main branch before it runs the command, and the command keeps any branch that is in use.

## Risks / Trade-offs

- [The session ends while Claude watches the checks] → Nothing is merged, and the pull request stays open for the
  person. Guild leaves no process of its own running.

- [Claude can skip a step or write something false in the record] → The record makes an omission visible. A
  block can be added for a step that fails often.
- [The texts work with one model and not with another] → The checks name the model. Another one is not claimed.
- [Two reviewers cost time and tokens] → Only complex changes have two, and minor ones have none.
- [The context uses tokens in every session] → It holds only the values that the method uses, and a test limits
  the text that Guild adds.
- [A bootstrap file older than the package does not understand the two texts] → Guild is not published yet, and
  `guild check` reports different versions with the command that aligns them.
- [OpenSpec can change its commands] → Its version is fixed, and a test completes a whole change with it.
