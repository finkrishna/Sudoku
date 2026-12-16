# Standing rules of engagement — Grok & Sol

Read this once. These rules apply to **every** task unless a brief explicitly overrides them, and
briefs will not repeat them. Product context and file ownership: `docs/PRODUCT_BRIEF.md`.

## Branching & isolation
- The default branch is **`master`**. Branch off `origin/master` unless the brief names another
  base. Never branch off the other agent's branch.
- Use one branch per task, named in the brief (`grok/NN-topic`, `sol/NN-topic`). Commit **and
  push** (`git push -u origin <branch>`).
- Never force-push. Never check out, commit to or push `master`, and never touch the other agent's
  branch.
- Work only in your own worktree: Grok `/Users/krishnaiyer/AI/Sudoku`, Sol
  `/Users/krishnaiyer/AI/Sudoku-sol`. Never touch `/Users/krishnaiyer/AI/Sudoku-integration`
  (it is the PM's).
- Edit only paths your track owns (see the ownership table in `PRODUCT_BRIEF.md`). If you need a
  change in a path you don't own, STOP and ask the PM.
- If a later backlog item depends on an earlier one that the PM has not merged yet, branch it off
  your own previous branch and say so in your report.

## Honesty (non-negotiable)
- **Never fabricate a number.** Accuracy, latency and model size must come from a run you actually
  did, with the command and dataset named. If you can't measure something, write `NOT MEASURED`
  and give the reason.
- **Never invent a constant and present it as a threshold** (for example a confidence cut-off or a
  blur radius). If you must pick one, say it was picked, make it configurable, and note where it
  came from.
- **Report unflattering results.** If the model reads handwriting at 70%, that is the finding.
  Never tune on the test set, never leak test images into training, and never cherry-pick photos.
- **Synthetic is not real.** Accuracy on MNIST or EMNIST or on rendered fonts is **not** accuracy
  on photos of real puzzles. Always label which dataset each number comes from.
- **Data and licensing:** use only datasets and libraries whose licence allows redistribution in a
  public repo. Record each one's source and licence in your report (and Sol in
  `docs/MODEL_CARD.md`). Never commit a dataset larger than 20 MB; add a download script instead.
- The solver must never present a guess as a solution. "No solution", "multiple solutions" and
  "conflict at r3c5" are valid outputs.

## Tests
- Keep the suite green. Each brief states the baseline. Run the tests you claim to have run.
- **Never weaken or delete a test to make it pass.** If a test's intent is genuinely obsolete,
  replace it with one that asserts the new correct behaviour, and explain why.
- Tests must exercise behaviour. A test that passes without exercising the property is worse than
  none. Watch for loops that never run, tautological assertions and inputs pinned so tightly the
  real defect can't appear.
- Pin dependency versions to the ones you actually tested.

## When to stop
- **STOP and write `STATUS: BLOCKED`** when:
  - the brief is ambiguous;
  - a design choice needs a product decision;
  - a premise of the brief is false;
  - following the brief would require dishonesty.
- Don't guess. Briefs contain errors, and catching one is wanted behaviour.
- If an item is blocked, skip it, say so and continue with the next backlog item.

## Reporting
Write to your outbox (`GROK_TO_PM.md` / `SOL_TO_PM.md`) using the header format in
`BUS_PROTOCOL.md`. Then include:
- branch name and commit SHA;
- what you built;
- test counts before and after, with the exact commands;
- the files you changed (flag any outside your owned paths);
- **anything that surprised you**;
- what you could not determine.

Report each backlog item as you finish it. Bus files are git-excluded, so never commit them.

## Backlog working
Work numbered backlog items **in order**, with one branch per item, and push each branch before
starting the next. Don't wait for PM review between items.
