# Merge that a person delegated

The person said yes to these pull requests. Take each one to its merge, and return only for a decision that is
theirs.

## 1. Watch

The yes covers the last commit that you pushed before you asked. Take it from your branch, with `git rev-parse HEAD`,
and not from GitHub, where another person can have added one before the answer. Then run
`gh pr checks <number> --watch` in the background, and tell the person that you are waiting.

When it ends, decide on what these commands say, and not on how the watch ended, because a lost connection also ends
it: `gh pr checks <number> --json name,bucket,link` and `gh pr view <number> --json state,mergeable,headRefOid`.

- **No checks yet**: they can take some minutes to appear. If there are none after five minutes, say it and ask
  whether to merge without them.
- **Some are pending, or GitHub does not answer**: watch again.
- **Another commit** that is not yours: do not merge. Say whose it is and ask again.
- **A check failed or was cancelled, or there are conflicts**: step 2.
- **At least one check, and all passed or were skipped**: step 3.

## 2. Correct

Do it without asking and without a report for each round.

1. Find the cause in the log of the check, with `gh run view <run> --log-failed`, or in the conflict.
2. If the cause is outside of the change, such as a machine that was not available, start that check again with
   `gh run rerun <run> --failed`, and change no file.
3. If not, correct it in the branch, with the same steps as any other change: a test that reproduces an error of the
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
2. If GitHub or the permissions refuse it, do not look for another way. Say it, do not clean up, and leave the merge to
   the person.

## 4. Clean up

1. In the main checkout, change to the main branch if the merged branch is in use there. If other changes prevent it,
   leave it and say so.
2. From the main checkout, run `npx --no guild prune --yes`. The yes includes it, so do not ask again. It removes every
   branch of this repository that was already merged.
3. If a part fails, say which one and its error. Do not repeat the merge.

## 5. Tell the person

Say that it is merged and what was removed. If something failed on the way, give for each failure its cause and its
correction.
