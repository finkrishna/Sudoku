# Sol — backlog 1 (OCR / handwriting track)

Worktree: `/Users/krishnaiyer/AI/Sudoku-sol`. Read `docs/AGENT_RULES.md` and
`docs/PRODUCT_BRIEF.md` first.
You own `tensorflow/**`, `eval/**`, `app/public/models/**`, `app/src/ocr/**` (except `types.ts`,
which is the PM's contract), and `docs/MODEL_*`. Never edit any other path under `app/`.
**Why this matters:** most digits in our users' photos are **handwritten**. The upstream model
(`app/public/tfjs_model`, trained in `tensorflow/train.ipynb`) only ever saw rendered fonts and
has no blank class. This is the product's critical path.

## S1 — `sol/01-ocr-baseline` (already checked out; rebase it onto `origin/master` first)
**Step 0: measure before you build.**
- Set up a reproducible Python environment under `tensorflow/` and pin versions. The system Python
  is 3.9.6, so use a newer one via `uv` or `pyenv` if you need it. Git-ignore the venv.
- Build an evaluation harness in `eval/`. It scores a cell classifier with **separate numbers for
  each dataset**, never mixed:
  - (a) the upstream printed-font set;
  - (b) held-out handwritten digits 1–9 (MNIST or EMNIST test split; record source and licence);
  - (c) **real cell crops** from photos in `/Users/krishnaiyer/AI/Sudoku-photos/`, if any exist
    by then, with ground truth from `labels.json` in that folder (the PM provides it). Don't commit
    those photos or crops to the repo.
- Measure the **upstream model** on every dataset you have. Report the accuracy and a 9×9 confusion
  matrix for each.
- If set (c) doesn't exist yet, write `NOT MEASURED — no real photos yet` and continue.
- **DoD:** one command reproduces every number in your report.

## S2 — `sol/02-model-v2` (off S1)
Train a cell classifier with **10 classes** (blank and 1–9). Optionally add a second output for
printed vs handwritten, but only if you can label that honestly from where the data came from.
- **Training data:**
  - upstream rendered fonts;
  - handwritten digits;
  - blank and near-blank cells: noise, grid-line remnants, pencil smudges.
  Use augmentation that mimics real cell crops (grid-line fragments at the edges, off-centre
  digits, blur, uneven lighting, slight rotation and perspective).
- **Never** train or tune on eval set (c).
- Export to TF.js, compatible with the `@tensorflow/tfjs` 4.x version in Grok's report (the PM will
  relay it; 4.22 if you don't have it yet). Write it to `app/public/models/digits-v2/`.
- Report accuracy per dataset against the S1 baseline, the confusion matrices, the model size in KB
  and the CPU inference time for a batch of 81 cells (say how and where you measured it).
- Write `docs/MODEL_CARD.md` covering the data sources with their licences, the training recipe and
  known weaknesses.

## S3 — `sol/03-ocr-module` (off S2)
- Implement `app/src/ocr/digitsV2.ts`, exporting a `CellRecognizer` (see `app/src/ocr/types.ts`)
  that loads `models/digits-v2`.
- **Its preprocessing must match training exactly.** Prove it with a parity test: the Python and
  TypeScript preprocessing should produce the same tensor (within a stated tolerance) on committed
  fixture crops.
- Write `docs/MODEL_CONTRACT.md` covering the input size, preprocessing, classes, the meaning of
  confidence, and whether it is calibrated.
- **Start condition:** the test runner (Vitest) comes from Grok's G1. If G1 is not on `master` yet,
  write the module and the Python side of the parity fixture, mark the TS test `PENDING G1`, push,
  and continue to S4.

## S4 — `sol/04-real-photo-eval` (off S3; needs real photos)
- Run an end-to-end, cell-level evaluation on real photos. Use Grok's pipeline crops if they're on
  `master`; otherwise use your own straightening, documented and labelled as such.
- Report:
  - accuracy split into blank / printed / handwritten;
  - the most common confusions, with crop thumbnails kept *outside* the repo;
  - a **recommended low-confidence threshold derived from the eval data** (for example, the
    threshold that flags X% of errors while touching Y% of cells), with that trade-off stated.
    Don't pick a round number.
- If there are no real photos, write `BLOCKED — needs photos` and stop.
