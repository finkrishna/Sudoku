# S1 · Upstream digit baseline

Run `sh eval/run.sh` from the repository root with Python 3.9.6 (tested on macOS arm64).
The script creates the ignored tensorflow/.venv, installs the pinned dependencies,
runs the harness tests and prints both confusion matrices. See [results](../eval/results.txt).
Only the two MNIST test files are downloaded, SHA-256 checked and cached in tensorflow/downloads.

## Method and limits

The [upstream project](https://github.com/atomic14/ar-browser-sudoku) (CC0)
supplies the shipped app/public/tfjs_model weights and generator. NumPy runs the
fixed float32 convolution, ReLU, max pooling and dense layers, skipping inference-time
dropout and taking argmax before softmax. Inputs are grayscale, dark on light,
resized with Pillow bilinear to 20×20 and standardized per image. This measures
isolated digit classification. Browser interpolation and numerical parity were
not verified. There is no blank class or grid detection in this evaluation.

* **Printed, 310/310 (100.00%).** The original PNGs and random state are absent.
  Reconstructed every Google Fonts test entry from tensorflow/image_to_font_map.txt
  (index divisible by ten, label index modulo nine plus one) with the notebook's
  drawing, blur, crop and noise recipe, choosing seed 0 for reproducibility.
  [Google Fonts](https://fonts.google.com/) licences are bundled per family in
  tensorflow/fonts/google.zip (SIL OFL or Apache 2.0). Excluded win and vi archives
  because redistribution rights were unclear. Full original set NOT MEASURED.
  Training used overlapping fonts and train.ipynb includes a final all_data fit.
  Independence from training cannot be assumed.
* **Handwritten, 6,716/9,020 (74.46%).** [MNIST](https://keras.io/api/datasets/mnist/)
  by LeCun, Cortes and Burges (CC BY-SA 3.0), official test IDX files from
  https://storage.googleapis.com/cvdf-datasets/mnist/ . All nonzero labels,
  cropped to nonzero ink bounds and inverted. No training or tuning. The most
  frequent error was 1 read as 7 (328). These are isolated digits, with no
  pencil marks, shadows or grid-line interference from Sudoku photos.
* **Real cells** — NOT MEASURED — no real photos yet (PM message 2).

## Evaluation dependencies

[NumPy 1.26.4](https://pypi.org/project/numpy/1.26.4/) (BSD-3-Clause) and
[Pillow 11.3.0](https://pypi.org/project/pillow/11.3.0/) (MIT-CMU).

# S2 · digits-v2

Run `sh eval/run_v2.sh` to evaluate the committed TF.js Layers model and S1.
Add `--train` to retrain and overwrite the export. Tested with the S1 Python
environment, Node v26.8.1 and [TensorFlow.js 4.22.0](https://www.npmjs.com/package/@tensorflow/tfjs/v/4.22.0)
(Apache 2.0). See [full matrices](../eval/results_v2.txt).

| Isolated cells | S1 | v2 |
|---|---:|---:|
| MNIST test 1–9 | 74.46% | 8857/9020 (98.19%) |
| S1 rendered subset, overlapping families | 100% | 307/310 (99.03%) |
| Reserved fonts, independent for v2 only | 100% | 609/612 (99.51%) |
| Synthetic blanks, seed 82 | No blank output | 1998/2000 (99.90%) |

MNIST 1→7 fell from 328 to 2, 4→9 from 251 to 8 and 9→4 from 32 to 9.
All three errors on reserved fonts were false blanks (2, 3 and 9).
Synthetic blanks share a generator with training. Real photos NOT MEASURED.
Faint writing, uncropped margins, pencil notes and stronger shadows remain
untested. No style output or confidence calibration.

## Recipe

Use the same sources and licences listed above. Download the SHA-256 checked
MNIST **train** pair only for fitting. Exclude zero. Use each cropped, inverted
digit once clean and once augmented. Render 1–9 with the upstream recipe for
each mapped Google font outside the 18 folders in `eval/train_v2.py` HOLDOUT,
once clean plus four augmentations. Reserve all styles in those folders
(68 files, seed 81 for evaluation). Add 12,000 simulated blanks. No test
samples used for fitting or tuning. The original S1 printed comparison
includes familiar typefaces and is descriptive only.

Training seed 42, 132,574 examples. Chosen simulation ranges in augment()
include ±2 pixel translation, variable scale, perspective, ±10° rotation,
partial edge lines, blur, directional shading, noise and short blank-cell
smudges. These are adjustable simulation choices without photo validation.
Input [batch,20,20,1] grayscale, dark ink on light, bilinear resize then
1 − pixel/255. Flatten, ReLU dense 192 and 96, softmax 0 (blank) through 9.
NumPy cross-entropy with Adam, shuffled batches of 256, nine epochs at
0.001 then three at 0.0003. Export final weights without model selection.

JSON plus float32 weights total 388.063 decimal KB. On macOS arm64 Apple M4,
Node TF.js pure JS CPU took 10.969 ms median for the first 81 MNIST nonzero
test cells (31 synchronous predict and readback runs after five warmups,
excluding loading and input preparation). Browser timing NOT MEASURED.

## S3b · SYNTHETIC full boards

At commit 0fbe507 run `(cd app && npm ci)`, `sh eval/run.sh` for S1 dependencies
and then `node eval/synthetic.mjs > eval/results_synthetic.txt` with Node 26.8.1.
The harness uses the S1 Python dependencies and data licences above, S2 TF.js
4.22.0 CPU, [esbuild 0.25.12](https://github.com/evanw/esbuild) (MIT) and
[mathjs 7.6.0](https://github.com/josdejong/mathjs) (Apache 2.0) from the app lock.
Pillow decodes JPEG to RGBA. Node supplies bitmap/canvas shims and serves local
model files through a fetch stub asserting the /Sudoku/ base. The production
readPuzzlePhoto function performs detection, rectification and cropping, then
calls digitsV2. Browser decoding and EXIF handling are outside this check.

Seed 83 generates one 1200×1200 page per held-out font face across S2’s 18
reserved families. Each valid completed pattern has shuffled digit identities
and 27 cells each of printed givens, handwritten fills and blanks assigned at
random. Puzzle uniqueness was not tested. Handwriting uses nonzero MNIST
test images sampled without replacement by label. Chosen simulation settings
include a 900 px grid, rotation within ±6°, independent corner offsets within
±35 px, Gaussian blur radius 0.6–2 px, a 65–85% to 100% light gradient and
JPEG quality 45–85. These ranges are illustrative, uncalibrated against photos.

All 68/68 boards returned 81 cells and all four corners within 25 px of truth
(chosen quarter-cell tolerance). [Confusion matrices](../eval/results_synthetic.txt)
include every returned board, with zero representing blank.

| SYNTHETIC class | S2 isolated | Pipeline | Edge mask | Mask + tight bounds |
| --- | ---: | ---: | ---: | ---: |
| Blank | 99.90% | 1836/1836 (100%) | 100% | 100% |
| Printed | 99.51% | 905/1836 (49.29%) | 77.83% | 96.95% |
| Handwritten | 98.19% | 981/1836 (53.43%) | 77.94% | 97.66% |

S2 used different isolated samples. The three board columns use identical
crops and weights. The pipeline called 614 printed and 549 handwritten digits
blank. Printed 8→6 occurred 79 times. Handwritten 1→blank occurred 138 times.
Replacing the outer 8 px with the crop's 75th percentile intensity reduced
interference from grid edges. Then cropping to pixels darker than 70% of
that paper estimate recovered most remaining losses without changing contrast,
resampling code or weights. Empty masks retain the masked crop. These exploratory
settings (MARGIN, INK_RATIO and CORNER_PX) were picked for diagnosis only.
The results implicate both edge remnants and excessive margins. Evaluate
adaptive line removal and ink bounds before resize on independent photos,
especially faint marks and strokes touching borders. No retraining or deployed
crop changes. Real photo accuracy is NOT MEASURED because photos are pending.

## S3c cell cleanup

Shared [defaults](../app/src/ocr/cleanup.json) are engineering choices for
synthetic cells. Set ratios in (0,1), with edgeFraction below half and
faintRatio above inkRatio. The following rules precede the S2 resize.

1. Retain S3b's paperQuantile 0.75 (sorted index floor of fraction × count)
   and inkRatio 0.70. Count pixels strictly below that fraction of paper
   in each original row and column.
2. Search the outer edgeFraction 0.12 of each axis, allowing more skew than
   S3b's 8 px mask. Picked lineCoverage 0.45 to catch partial lines around
   half a cell long. Replace everything through the innermost qualifying
   line plus haloFraction 0.02 with paper, rounding both widths up. The
   halo approximates the generator's maximum 2 px blur on 100 px cells.
3. Use eight neighbors to connect diagonals. Require vertical extent minSpan
   0.18 (chosen to reject flecks well below the simulated digit height) and
   at least one pixel outside all four edge bands. Without the latter check,
   114 development blanks became digits. Choose greatest pixel count,
   breaking ties by first pixel in scan order. Retry if empty with faintRatio
   0.89, picked to include the 204/240 pencil fixture. If still empty use white.
4. Crop original cleaned intensities to that component's bounding rectangle.
   Center by padding with paper to at least ceil(minAspect × height) pixels
   wide, odd extra pixel on the right. Picked 0.35 to limit stretching of
   narrow ones while retaining S2's square resize. For faint fallback alone,
   map crop minimum to black and paper to white linearly, clipping above
   white and rounding halves up to recover low contrast.

A detached stroke may fall outside the winning box. Long edge strokes can
be masked, faint shadows amplified and very short marks discarded. Four
constructed cases passed exact tensor parity and model predictions (pencil
7, line-touching 7, thin 1, specks blank). Real photos NOT MEASURED, pending data.

With S3b dependencies, run from root using the following commands.

```
node eval/synthetic.mjs 83 > eval/results_cleanup_dev.txt
node eval/synthetic.mjs 20261216 > eval/results_cleanup_fresh.txt
```

| SYNTHETIC boards | Blank | Printed | Handwritten |
|---|---:|---:|---:|
| S3b development before | 1836/1836 (100%) | 905/1836 (49.29%) | 981/1836 (53.43%) |
| [Development after](../eval/results_cleanup_dev.txt) | 1836/1836 (100%) | 1783/1836 (97.11%) | 1782/1836 (97.06%) |
| [Fresh after](../eval/results_cleanup_fresh.txt) | 1836/1836 (100%) | 1773/1836 (96.57%) | 1794/1836 (97.71%) |

Both runs returned 68/68 boards within the S3b corner tolerance. Links include
all confusion matrices. After freezing cleanup, seed 20261216 changed layouts
and distortions and excluded the last 222 entries of each seed 83 shuffled
MNIST pool (maximum development usage per class). The same reserved fonts
and generator remain. Fresh printed 1→7 occurred 29 times and 1→8 eight times.
Handwritten 8→9 occurred four times.

Kept S2 weights. The development gain with existing tight-glyph training
supports fixing framing first. Retraining might address narrow ones but
cleaning already cropped glyphs could erase genuine strokes and suppress
the blank noise augmentation. No paired evidence of retraining benefit.
Python cell() defaults to raw-cell cleanup for parity. S2 training and
isolated evaluation explicitly retain their original pre-cropped inputs.

## S5 candidate notes and style

SYNTHETIC only. Real-photo accuracy and calibration are NOT MEASURED
because this evaluation has no labeled real photos. No new dependencies.
Same S1–S3 sources and licenses, including MNIST (CC BY-SA 3.0) and
Google Fonts (per-family OFL or Apache 2.0).

For each 100 px blank cell, sample 1–4 distinct digits and distinct sites
on a 3×3 lattice excluding the center, spaced 31 px apart. Chosen note
heights 16–26 px, widths capped at 25 px, gray 60–150 simulate small
edge and corner writing. The separate notes RNG preserves board layout
and distortions. Sample with replacement from the first 250 shuffled
test glyphs per digit for evaluation. Full digits come from the opposite
end. Seed 517 changes layouts and distortions but reuses reserved fonts
and may share test glyphs with previous runs. No test data used to fit.

S5 supersedes S3c minSpan 0.18 with **0.36** in cleanup.json, picked
above 26% plus room for blur and below ordinary 55–75% handwriting.
This applies to both contrast passes before resizing. Short answers can
disappear and connected notes can survive. Digit weights are unchanged.

Train the independent style network described in MODEL_CONTRACT with
S2 Adam for 12 epochs, seed 505. Use 12,000 renders cycling through
training fonts, 12,000 samples drawn from the first 12,000 nonzero MNIST
train examples and 2,000 note cells from those same training pools.
Vary darkness for both origins over the same range, blur and dim before
classification. Notes teach abstention, cleanup handles blank detection.
Generator-specific appearance may make style easier than on paper.

Run from root with S3 dependencies. For the before measurement use
the S5 note generator with the original e3916a0 recognizer and cleanup,
before training or changing minSpan.

```
NOTES=1 node eval/synthetic.mjs 517 > eval/results_notes_before.txt
tensorflow/.venv/bin/python -B eval/train_kind.py
node eval/synthetic.mjs 83 > eval/results_s5_83.txt
node eval/synthetic.mjs 20261216 > eval/results_s5_20261216.txt
NOTES=1 node eval/synthetic.mjs 517 > eval/results_s5_517.txt
wc -c app/public/models/digits-v2/*
```

Total 499,435 bytes uncompressed including manifest, 385,960 digit weight
bytes and 111,372 style weight bytes. Each run returned and aligned 68/68
grids. Counts below are correct out of 1,836 per column.

| SYNTHETIC seed | Blank or notes | Printed digit | Handwritten digit |
|---|---:|---:|---:|
| 83 S3c → S5 | 1836 → 1836 | 1783 → 1788 | 1782 → 1785 |
| 20261216 S3c → S5 | 1836 → 1836 | 1773 → 1778 | 1794 → 1797 |
| 517 notes before → after | 49 → 1835 | 1775 → 1775 | 1775 → 1777 |

Notes improved from 2.67% to 99.95%. One became a 2.
On seed 517 kind accuracy including abstentions and digit mistakes was
1813/1836 printed (98.75%, 14 unknown) and 1788/1836 handwritten
(97.39%, zero unknown). Count a digit or blank mismatch as one error,
ignoring style. Of 68 boards, 19 (27.94%) had zero errors, 25 (36.76%)
had one, and 24 (35.29%) had two or more.

### Review threshold

**SYNTHETIC-DERIVED, provisional until real photos**. Recommend flagging
digit confidence strictly below **0.95**. Using a chosen review budget
of about six cells per board on development seed 83, this flags 411/5508
and catches 74/99 errors. Moving to 0.98 costs 198 more reviews for seven
more errors there. No change to the app's threshold.

| Seed 517 cutoff | Cells flagged / 5508 | Errors caught / 121 |
|---:|---:|---:|
| 0.50 | 24 | 13 |
| 0.60 | 72 | 36 |
| 0.70 | 136 | 67 |
| 0.80 | 212 | 79 |
| 0.90 | 305 | 88 |
| **0.95** | **426 (7.73%)** | **97 (80.17%)** |
| 0.98 | 642 | 110 |
| 0.99 | 848 | 112 |
| 0.995 | 1092 | 115 |
| 0.999 | 1686 | 119 |

At 0.95, 329 correct cells are flagged and 24 errors remain unflagged.

## S6 · Pipeline fine-tuning and review suggestions

SYNTHETIC only. Fixed the recipe before inspecting seed 918273. New layouts,
distortions and sampling, same reserved font families and MNIST test pool.
Glyphs can overlap across evaluation runs. The boards use a permuted cyclic
solution with 54 filled cells. Real photo accuracy and real player mistake
frequency are NOT MEASURED because no labeled collection is available.

From root with S5 dependencies, preserve the exact S5 weights before comparing.
The before and after files in eval/results_s6_* include confusion matrices
by source, kind counts, confidence curves and board counts.

```sh
git show 805ef46:app/public/models/digits-v2/weights.bin > tensorflow/downloads/s5.bin
cp tensorflow/downloads/s5.bin app/public/models/digits-v2/weights.bin
TRAIN_CROPS=1 NOTES=1 node eval/synthetic.mjs 630019
tensorflow/.venv/bin/python -B eval/finetune.py
for seed in 83 517 20261216 918273; do
  NOTES=$((seed==517 || seed==918273)) node eval/synthetic.mjs "$seed"
done
cp tensorflow/downloads/s6.bin app/public/models/digits-v2/weights.bin
for seed in 83 517 20261216 918273; do
  STUDY=1 NOTES=$((seed==517 || seed==918273)) node eval/synthetic.mjs "$seed"
done
STUDY=1 NOTES=1 MISTAKE=1 node eval/synthetic.mjs 918273
wc -c app/public/models/digits-v2/*
```

Used the S1 sources and licences above. Three passes over 276 non-reserved
Google font files with MNIST train answers and train notes. All 828 boards
aligned. Captured 67,068 real readPuzzlePhoto → preprocess tensors as grayscale
bytes in ignored pipeline.bin. Replayed 54,077 clean nonzero MNIST train crops
to retain glyph variety. Chose 12 epochs of S2 Adam scaled to 0.35 for smaller
updates from S5, seed 630020. No evaluation examples for fitting or model
selection. Only digit weights changed, still 385,960 bytes and 499,435 bytes
including manifest and kind model. Cleanup and kind rules remain as in S5.

All runs returned and aligned 68/68. Board errors count digit and blank
mismatches. Each source has 1,836 cells. Kind accuracy includes abstentions.
Seeds 517 and 918273 use notes in blank positions.

| Seed | Run | Blank | Print | Hand | Print kind | Hand kind | 0 errors | 1 error | 2+ errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 918273 | before | 99.89% | 96.35% | 97.39% | 98.26% | 97.55% | 22 (32.4%) | 18 (26.5%) | 28 (41.2%) |
| 918273 | after | 99.95% | 100.00% | 98.15% | 99.24% | 97.55% | 40 (58.8%) | 22 (32.4%) | 6 (8.8%) |
| 83 | before | 100.00% | 97.39% | 97.22% | 98.80% | 96.95% | 22 (32.4%) | 20 (29.4%) | 26 (38.2%) |
| 83 | after | 100.00% | 99.78% | 98.20% | 99.56% | 96.95% | 42 (61.8%) | 18 (26.5%) | 8 (11.8%) |
| 517 | before | 99.95% | 96.68% | 96.79% | 98.75% | 97.39% | 19 (27.9%) | 25 (36.8%) | 24 (35.3%) |
| 517 | after | 99.95% | 99.89% | 98.20% | 99.51% | 97.39% | 40 (58.8%) | 20 (29.4%) | 8 (11.8%) |
| 20261216 | before | 100.00% | 96.84% | 97.88% | 98.31% | 97.33% | 28 (41.2%) | 18 (26.5%) | 22 (32.4%) |
| 20261216 | after | 100.00% | 99.89% | 98.37% | 98.69% | 97.39% | 42 (61.8%) | 20 (29.4%) | 6 (8.8%) |

| Seed | Accuracy (%) | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 918273 | before | 99.89 | 90.53 | 99.27 | 98.20 | 98.18 | 95.78 | 95.86 | 99.28 | 97.78 | 97.13 |
| 918273 | after | 99.95 | 99.51 | 99.27 | 98.45 | 99.74 | 98.59 | 99.51 | 99.28 | 98.77 | 98.56 |
| 83 | before | 100.00 | 92.05 | 98.36 | 99.03 | 98.29 | 96.87 | 97.82 | 98.97 | 96.84 | 97.58 |
| 83 | after | 100.00 | 98.80 | 99.06 | 99.76 | 99.27 | 98.31 | 99.51 | 99.74 | 98.16 | 98.31 |
| 517 | before | 99.95 | 90.50 | 98.76 | 97.65 | 97.78 | 95.27 | 97.01 | 98.77 | 97.07 | 98.08 |
| 517 | after | 99.95 | 100.00 | 99.26 | 99.22 | 99.51 | 98.11 | 99.75 | 99.51 | 97.80 | 98.32 |
| 20261216 | before | 100.00 | 90.31 | 99.75 | 98.78 | 99.25 | 97.56 | 96.41 | 99.26 | 97.11 | 97.64 |
| 20261216 | after | 100.00 | 99.74 | 99.75 | 99.51 | 99.75 | 97.80 | 99.28 | 99.51 | 98.55 | 98.35 |

The largest gain was class 1. On 918273 the old provisional confidence
cutoff (<0.95) flags 125 cells and catches 26/35 errors after fine-tuning.
Nine errors remain outside review. Confidence remains uncalibrated.

### Suggestion study

Use the app solver. Abstain if the current grid has any completion.
Try one replacement at a time across all cells with the next two softmax
classes (ranks 2 and 3, including blank). Suggest only if exactly one
cell/value pair removes all conflicts and admits at least one completion.
Multiple solutions qualify for consistency only. Score against the visible
entry. Labels are hidden during selection. Research logs also report rank
2 alone first, then both alternatives.

| Seed | Correct suggestions / boards with OCR errors | Wrong / suggestions | Boards fully repaired if accepted |
| --- | --- | --- | --- |
| 918273 | 20/28 (71.4%) | 0/20 | 19/28 |
| 83 | 13/26 (50.0%) | 0/13 | 13/26 |
| 517 | 17/28 (60.7%) | 0/17 | 17/28 |
| 20261216 | 19/26 (73.1%) | 0/19 | 18/26 |

Precision was 69/69 on consistent synthetic puzzles. Rank 2 alone found
15/28 on 918273. On the separate 918273 stress run, advance the first
handwritten answer on each board by one modulo nine before rendering.
Keep that mark as OCR truth. Of 28 boards with OCR errors, none received a
suggestion. On the other 40 boards OCR was perfect, yet 11 received a
wrong suggestion (precision 0/11, wrong rate 100%). Rank 2 alone was
also wrong 5/5. This artificial stress distribution cannot predict field
precision. One solvable edit can contradict the photo.

**Recommendation** — defer specific replacement suggestions until validated
on labeled photos including genuine mistakes. Prototype a review prompt
showing the crop and conflict, let the player keep the entry, and require
explicit confirmation for every change. No UI or runtime suggestion changes.

## Real-image evaluation

S4 at e081829 uses [Lexski/sudoku-image-recognition](https://huggingface.co/datasets/Lexski/sudoku-image-recognition)
(CC0-1.0). No training or train images used. The metadata has no capture-type
or handwriting labels. Photo and screenshot results are pooled because file
format does not reliably distinguish them. Kind accuracy is NOT MEASURABLE.
Solved cells use the indicated digit. All unsolved cells count as blank.

From the repository root with the dataset under ../Sudoku-photos/lexski/data
and an empty output directory for each split, the commands used were

```sh
mkdir -p eval/s4_val eval/s4_test ../Sudoku-photos/s4-errors
node eval/s4.mjs val
tensorflow/.venv/bin/python -B eval/s4.py val
node eval/s4.mjs test
tensorflow/.venv/bin/python -B eval/s4.py test
```

Pillow 11.3.0 handles decoding and EXIF orientation. Node shims bitmap and canvas
transport, so browser decoding differences remain possible. The app's still-image
path runs at native input dimensions with digits-v2. Oracle runs the same warp,
crops and recognizer using TL, BL, BR, TR annotations directly. Annotations can
extend outside distorted grids. The chosen geometric criterion requires every
corner within 5% of the mean annotated edge length (about 0.45 cell, configurable
as the second Node argument). Only matched boards contribute pipeline OCR
statistics. Oracle covers all boards, so these populations differ.

Recommend reviewing confidence **below 0.90**. This maximized error-detection
F1 on the validation pipeline over 0 through 1 in steps of 0.01 (lowest cutoff
wins ties). Only 19/200 validation boards matched (172 missing, 9 outside).
Review flagged 241/1,539 cells and caught 128/190 errors. The small matched
sample limits how well this recommendation may transfer to other detectors.

In eval/s4_{val,test}.json, matrix rows are truth and columns prediction
(0 blank, then 1–9). Top entries give count, truth, prediction. Groups give
correct and total for empty, candidates and digits in order. Boards count
0, 1 and 2+ errors. Review and validation curve triples give cutoff, flagged
cells and caught errors. The test split was run once with settings frozen.

### Held-out results

23/200 grids matched (11.5%). The detector returned no grid for 170 and
missed tolerance for 7. End-to-end, 10/200 boards were perfect (5%).

| Measure | Matched pipeline | Oracle corners |
|---|---:|---:|
| Empty | 508/560 (90.71%) | 2936/3018 (97.28%) |
| Candidates | 344/396 (86.87%) | 4741/5010 (94.63%) |
| Digit | 842/907 (92.83%) | 6823/8172 (83.49%) |
| Perfect boards | 10/23 (43.48%) | 120/200 (60%) |
| One error | 2/23 (8.70%) | 8/200 (4%) |
| Two or more | 11/23 (47.83%) | 72/200 (36%) |
| Review flags | 139/1863 (7.46%) | 631/16200 (3.90%) |
| Errors caught | 99/169 (58.58%) | 415/1700 (24.41%) |

Matched boards most often turned blanks into 1 (55), 4 (13), 2 (11)
or 8 (10). Oracle most often lost 7 (151), 9 (145), 6 (129), 8 (128)
and 5 (120) to blank. Review missed 1,285 oracle errors. Several worst
oracle examples show light digits against dark or multicolored backgrounds.
Matched failures include skewed paper grids and small candidate marks.
These are observations from the gallery, not measured causes.

## S7 · Polarity and Lexski fine-tune

Training now includes the Lexski CC0 train split
([Lexski/sudoku-image-recognition](https://huggingface.co/datasets/Lexski/sudoku-image-recognition),
1,000 images) in addition to the S6 sources. Val (200) selects the checkpoint.
Test (200) is scored once after that choice. Oracle corners only, so this is
reading accuracy, not grid detection. Solved cells use the indicated digit.
Unsolved cells, including pencil candidates, count as blank. Pillow 11.3.0
decodes images and applies EXIF orientation. Node builds the cell bins.

### Photo and screenshot labels

`../Sudoku-photos/lexski/kind_labels.json` (the same directory as `.scratch/lexski`)
labels the puzzle medium by eye. **photo** means the puzzle is on physical
paper. **screenshot** means the puzzle is on a display, including a phone UI
capture and a photograph of a monitor. File type and EXIF do not separate
them: every reviewed file lacks EXIF, and 384/400 val+test images are WebP.
The directory is read-only, so two validation corrections live in `eval/s7.py`
and are applied at score time. val 25 (`images\5kkwnia2v9yc1.webp`) is a phone
UI. val 135 (`images\oj7aa5ao7nxc1.webp`) is a photograph of a monitor.

A full look at all 58 images labeled photo found those 2 errors (2/58, 3.4%).
Eight screenshot labels inspected afterwards all agreed (0/8). The other 334
screenshot labels were not opened one by one.

Stored counts before correction: val 27 photo / 173 screenshot, test 31 / 169.
After the two corrections, val scoring uses 25 photo boards.

### Polarity

S7, now replaced, inverted a crop when its median was strictly below 128.
`before` in the table below is S6 weights with that step forced off
(`invertBelow` 0). `polarity` is the same weights with the median step on.
`after` is the fine-tuned weights with the median step on. The parity fixture
still includes an inverted thin one.

S8 replaces the median test. See the S8 section. `invertBelow` remains only
as an off switch: 0 skips polarity, and any positive value enables the stroke
rule. The shipped value is 1. It is not a gray cutoff.

### Fine-tune

Start from `tensorflow/downloads/s6.bin`. Replay polarity-on train cells
(negative labels clipped to blank), `finetune.examples()` (synthetic pipeline
cells and MNIST train digits) and 500 narrow synthetic ones (NumPy seed 714).
Adam, 8 epochs, NumPy seed 713, `rate_scale` 0.25. Keep the epoch with the
fewest validation cell errors. The saved `weights.bin` matches the final-epoch
`last.bin` and differs from `s6.bin`, so epoch 8 was strictly best. This
session did not retrain. It reproduced the frozen scores.

Commands, from the repository root, after `node eval/lexski.py` has written
RGBA sidecars and `node eval/s7.mjs` has written the cell bins:

```sh
tensorflow/.venv/bin/python -B eval/s7.py train
tensorflow/.venv/bin/python -B eval/s7.py val
tensorflow/.venv/bin/python -B eval/s7.py test
NOTES=1 node eval/synthetic.mjs 918273 > eval/results_s7_918273.txt
```

The threshold is the validation cutoff in steps of 0.01 that maximises
2 × caught / (errors + flagged), the F1 of the review flag. The lowest
cutoff wins a tie. Test uses the
frozen cutoff from that same run. Confidence stays uncalibrated. The app
threshold is unchanged.

### Held-out oracle cells

Groups are correct/total for empty, candidates, then digits. Boards are
0, 1 and 2+ cell errors.

| Test | Empty | Candidates | Digits | Errors | Boards 0/1/2+ |
|---|---:|---:|---:|---:|---:|
| before, all | 2936/3018 (97.28%) | 4741/5010 (94.63%) | 6823/8172 (83.49%) | 1700 | 120/8/72 |
| polarity, all | 2937/3018 (97.32%) | 4751/5010 (94.83%) | 7863/8172 (96.22%) | 649 | 137/10/53 |
| after, all | 2998/3018 (99.34%) | 4888/5010 (97.56%) | 7871/8172 (96.32%) | 443 | 148/10/42 |
| before, photo | 602/665 (90.53%) | 420/542 (77.49%) | 1216/1304 (93.25%) | 273 | 3/3/25 |
| polarity, photo | 603/665 (90.68%) | 420/542 (77.49%) | 1183/1304 (90.72%) | 305 | 3/3/25 |
| after, photo | 645/665 (96.99%) | 473/542 (87.27%) | 1161/1304 (89.03%) | 232 | 4/5/22 |
| before, screenshot | 2334/2353 (99.19%) | 4321/4468 (96.71%) | 5607/6868 (81.64%) | 1427 | 117/5/47 |
| polarity, screenshot | 2334/2353 (99.19%) | 4331/4468 (96.93%) | 6680/6868 (97.26%) | 344 | 134/7/28 |
| after, screenshot | 2353/2353 (100%) | 4415/4468 (98.81%) | 6710/6868 (97.70%) | 211 | 144/5/20 |

On paper photos, polarity alone increased errors (273 to 305) and lowered
digit accuracy. Fine-tuning then cut photo errors to 232 by recovering blanks
and candidates. Photo digit accuracy is still lower than S6 without polarity
(89.03% versus 93.25%). The large overall digit gain is mostly dark-mode
screenshots (81.64% to 97.26% from polarity, then 97.70% after fine-tuning).
After fine-tuning, the most common test mistakes are still digits read as
blank: 1 (46), 4 (34) and 7 (26) overall. On photos the leaders are 1→blank
(20) and blank→1 (18).

Validation selected confidence **below 0.78**. On test that flags 377/16200
cells (2.33%) and catches 204/443 errors (46.05%). On the 31 photo boards it
flags 243 cells and catches 137/232 errors. Val itself, same cutoff: 551
flagged, 284/700 caught.

## S8 stroke polarity

The median rule and the fine-tune both cut photo digit accuracy. On val
(25 photo boards after the two label corrections, 175 screenshots), 109 photo
cells had median below 128. Their raw border median was 112, and the
interior 10th percentile sat 24 levels below that. They are dark ink on dim
paper. Screenshot cells under the same rule had border median 36 and an
interior 90th percentile 43 levels above that paper. Inverting the photo cells with S6 weights took those
digit cells from 58/65 correct to 7/65. On cells the median rule did not
change, the fine-tune moved photo digits from 922/1114 to 881/1114 and photo
empties from 542/819 to 712/819. Net val photo errors still fell, so the
fine-tune weights were kept. No retraining.

The replacement compares ink with paper inside one cell. A board-wide
grid-line vote left mixed screenshots half-inverted and gave back screenshot
digits (best val result 7314/7651 versus 7350/7651 for the median rule).
The per-cell rule does not. Paper is the upper-middle rank of the interior
outside `edgeFraction`. The dark and light tails are the `strokeTail` 0.08 ranks.
`polarityMargin` 20 and `darkBackground` 72 were picked on val: fallbacks
64 and 72 tied on the fine-tuned photo and screenshot error counts, 80
inverted 6 photo cells and lost a photo digit, and tail 0.10 lost screenshot
digits (7445/7651 to 7433/7651). Python and TypeScript matched on all
16200 val cells.

Val, fine-tuned weights, stroke rule, cutoff re-derived as 0.77:

| Val | Empty | Candidates | Digits | Errors | Boards 0/1/2+ |
|---|---:|---:|---:|---:|---:|
| all | 2327/2347 (99.15%) | 4928/5023 (98.11%) | 8385/8830 (94.96%) | 560 | 159/3/38 |
| photo | 398/417 (95.44%) | 340/429 (79.25%) | 940/1179 (79.73%) | 347 | 2/1/22 |
| screenshot | 1929/1930 (99.95%) | 4588/4594 (99.87%) | 7445/7651 (97.31%) | 213 | 157/2/16 |

The same weights with the median rule scored photo digits 890/1179 and
screenshot digits 7350/7651. With polarity forced off they scored photo
digits 940/1179 and screenshot digits 5584/7651.

Photo 1→blank on that val run was 17, against 4 for S6 on the same pixels.
15 of the 17 still contain ink, so cleanup did not drop the stroke. Eleven
photo digits were cleaned to white. Their tallest remaining component was
at most 35% of the cell, and 198/429 photo note cells already reach 36%.
Lowering `minSpan` would keep notes before it recovered those digits.
`minSpan` is unchanged. Synthetic seed 918273 with notes is unchanged from
S7: blanks/notes 1836/1836, printed 1836/1836, handwritten 1803/1836,
boards 41/22/5, 33 errors.

Test was scored once, at the val cutoff 0.77. Oracle corners, stroke rule,
fine-tuned weights.

| Test | Empty | Candidates | Digits | Errors | Boards 0/1/2+ |
|---|---:|---:|---:|---:|---:|
| all | 2997/3018 (99.30%) | 4889/5010 (97.58%) | 7926/8172 (96.99%) | 388 | 151/9/40 |
| photo | 644/665 (96.84%) | 473/542 (87.27%) | 1194/1304 (91.56%) | 200 | 4/6/21 |
| screenshot | 2353/2353 (100%) | 4416/4468 (98.84%) | 6732/6868 (98.02%) | 188 | 147/3/19 |

Photo digits rose from 89.03% to 91.56% and are still short of the S6
no-polarity baseline, 93.25% (1216/1304). Photo errors fell from 232 to 200,
which is also below the S6 error count of 273. Screenshot digits rose from
97.70% to 98.02%. The leading photo mistakes are blank→1 (18) and 1→blank
(17). On test, 0.77 flags 318/16200 cells (1.96%) and catches 168/388 errors
(43.30%). On the 31 photo boards it flags 213 and catches 113/200.

### Synthetic seed 918273

Same generator as S6, notes on. Compared with `eval/results_s6_after_918273.txt`.

| | Blank | Printed | Handwritten | Print kind | Hand kind | Boards 0/1/2+ | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| S6 after | 1835/1836 (99.95%) | 1836/1836 | 1802/1836 (98.15%) | 1822/1836 (99.24%) | 1791/1836 (97.55%) | 40/22/6 | 35 |
| S7 | 1836/1836 (100%) | 1836/1836 | 1803/1836 (98.20%) | 1822/1836 (99.24%) | 1785/1836 (97.22%) | 41/22/5 | 33 |

Handwritten style lost six digits to `unknown` (1791 to 1785). Notes that had
been called handwritten once are now all `unknown` (1836/1836). Digit errors
fell by two. No UI change.
