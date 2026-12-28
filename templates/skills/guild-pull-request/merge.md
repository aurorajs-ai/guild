# Merge that a person delegated

The person said yes to these pull requests. Take each one to its merge, and return only for a decision that is
theirs.

## 1. Watch

The yes covers the commit that the pull request had when you asked: the last one that you pushed, or the one of another
person that you named in the question. Do not take it from GitHub now, where another one can have arrived before the
answer. If you do not know it, for example in a later session, say which commit there is and ask. Then run
`gh pr checks <number> --watch` in the background, and tell the person that you wait
as long as the checks do.

When it ends, decide on what these commands say, and not on how the watch ended, because a lost connection also ends
it: `gh pr checks <number> --json name,bucket,link` and `gh pr view <number> --json state,mergeable,headRefOid`.
Follow the first line that is true:

- **It is already merged**: step 4. **It is closed**: stop and say it.
- **It has a commit that the yes does not cover**: do not merge. Say which one and whose it is, and ask again.
- **There are conflicts, or a check failed or was cancelled**: step 2. With conflicts GitHub can start no checks.
- **There are no checks**: they can take some minutes to appear. If there are none after five minutes, say it and ask
  whether to merge without them.
- **Some check is pending, `mergeable` is `UNKNOWN`, or GitHub does not answer**: wait one minute and watch again. If
  five readings in a row say the same, stop, say what is missing and ask whether to continue.
- **All the checks passed or were skipped**: step 3.

## 2. Correct

Do it without asking and without a report for each round.

1. Find the cause in the log of the check, with `gh run view <run> --log-failed`, or in the conflict.
2. If the cause is outside of the change, such as a machine that was not available, start that check again with
   `gh run rerun <run> --failed`, and change no file.
3. If not, correct it in its worktree, with the same steps as any other change: a test that reproduces an error of the
   behavior, the review that `guild-review` asks for, and the whole suite. For a conflict, merge the main branch into
   yours. Do not rewrite commits that are already pushed.
4. Push, update the record, keep the new commit, and go back to step 1.

Stop and ask when the correction:

- has readings that lead to different changes;
- changes what the pull request delivers;
- removes, skips or weakens a check or a test;
- needs an approval of the profile.

Stop too when you do not find the cause, or when the same check fails for the third time. Say which check it is, its
error and what you tried. The answer continues the work, and the yes is still valid.

## 3. Merge

With several repositories, wait until all of them can be merged, and respect their order.

1. Run `gh pr merge <number> --merge --match-head-commit <commit>`. If the repository does not allow merge commits, use
   the method that it allows.
2. Read its state again. If it is still open, GitHub put it in a queue: say it, and wait as in step 1 until it is
   merged.
3. If GitHub or the permissions refuse it, do not look for another way. Say it, do not clean up, and leave the merge to
   the person.

## 4. Clean up

1. Leave the worktree with `ExitWorktree` and `keep`: step 3 removes it, after its checks. If the session began in that
   worktree, it cannot leave it: skip step 3, and tell the person to run its command later in the main checkout.
2. If the merged branch is in use in the main checkout, because the work began there, change it to the main branch. If
   other changes prevent it, leave it and say so.
3. Run `npx --no guild prune --yes` in the main checkout of each repository. The yes includes it, so do not ask again.
   It removes every branch that was already merged, with its worktree.
4. If the change has a task, run `npx --no guild board sync` once. It moves to Done the tasks whose pull request was
   merged.
5. If a part fails, say which one and its error. Do not repeat the merge.

## 5. Tell the person

Say that it is merged, what was removed and which task is Done. If something failed on the way, give for each failure its cause and its
correction.
