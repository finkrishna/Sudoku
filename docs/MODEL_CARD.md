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

From the repo root run `(cd app && npm ci)`, `sh eval/run.sh` for S1 dependencies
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
