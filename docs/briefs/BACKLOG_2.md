# Backlog 2 (both tracks)

Rules: `docs/AGENT_RULES.md`. Base: `integration` at 778bbd5 (48 unit tests and 2 e2e tests pass).
**Neither agent commits or pushes.** Leave changes in the working tree; the PM commits per item.
Keep scratch files in `.scratch/` inside your worktree. Ownership is unchanged
(see `PRODUCT_BRIEF.md`).

## Grok (app track)

### G6 — `grok/06-mobile-and-load`
1. **Load time:** the main JS chunk is about 1.9 MB raw. Lazy-load TF.js and the recognizer
   (dynamic `import()`), so the first paint doesn't wait for them. Show a "loading reader…" state.
   Report bundle sizes before and after from actual builds. Don't edit `app/src/ocr/**`; if you
   need a change there, report BLOCKED.
2. **Mobile e2e:** add Playwright projects for a phone viewport (`devices["iPhone 13"]`, which
   is WebKit, and `devices["Pixel 7"]`). Run the existing review flow on both. Save
   screenshots of the review grid and the solved state under `.scratch/` (not committed), and
   describe them. Fix layout problems you find: tap targets must be at least 44 px, and the grid
   must fit a 375 px wide screen without horizontal scroll.
3. **Edit-path e2e:** the G5 test never exercised the edit loop because the read was 81/81. Add a
   test that forces it. A Playwright route can stub the model response, or you can use a fixture
   cell that is guaranteed to be misread. Verify that editing a cell, seeing the conflict
   highlight, clearing it and solving all work in a real browser.
4. **Accessibility basics:** cells must be buttons with `aria-label`s such as "row 3 column 5,
   7, read with low confidence". The number pad must be keyboard-operable. Add a test.

## Codex (OCR track, "Sol")

### S5 — `sol/05-kind-and-pencil`
1. **Pencil marks (candidate notes).** Real partly solved puzzles often have small candidate
   digits written in cell corners. These must read as **blank**, not as a digit.
   - Add synthetic pencil-mark cells (1–4 small digits in corners or edges, from MNIST *train*
     for training and MNIST *test* for evaluation).
   - Measure the current model on them **first**, then improve it through cleanup rules and/or
     retraining.
   - Report the before and after on a fresh-seed evaluation set, without regressing the S3c
     numbers (report those too).
2. **Printed vs handwritten (`kind`).** Add a second output. Origin labels are honest: font
   renders are printed, MNIST is handwritten. Report kind accuracy per class on the fresh-seed
   synthetic set, and have digitsV2 return `kind` with its confidence rule documented in
   MODEL_CONTRACT. The UI already styles `kind`.
3. **Whole-puzzle metric.** On the fresh synthetic set, report the share of puzzles read with
   **0 errors**, 1 error, and 2+ errors. This is what a user experiences.
4. **Provisional confidence threshold.** From the synthetic data, report the
   error-flagging vs cells-flagged trade-off curve. Recommend a value, labelled
   **SYNTHETIC-DERIVED, provisional until real photos**. Don't edit Grok's `confidence.ts`; the
   PM will relay the value.

Parity between Python and TS must still hold. The model size must stay reasonable; report it.
