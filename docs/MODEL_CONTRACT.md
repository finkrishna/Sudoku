# digits-v2

Import the named `digitsV2` recognizer from `app/src/ocr/digitsV2.ts`. Its optional
warm-up call `load()` and first recognition share a TFJS Layers model loaded from
`models/digits-v2/model.json` relative to Vite’s `import.meta.env.BASE_URL` (fallback `/` in Node/tests) with adjacent `weights.bin`. Failed loads can retry.
For example, a base of `/Sudoku/` serves the digit files and adjacent kind.bin under `/Sudoku/models/digits-v2/`. The standalone check uses
@tensorflow/tfjs 4.22.0 as in S2.

## Input

Supply perspective-corrected cells in row-major order, normally 81. Each crop
has positive width and height and either one grayscale byte per pixel or four
RGBA bytes per pixel in scanline order. Supply opaque or precomposited images.
For color input we chose Pillow's L conversion, ignoring alpha and rounding
(19595 R + 38470 G + 7471 B) / 65536. Training consumed grayscale.

Apply [cell cleanup](MODEL_CARD.md#s3c-cell-cleanup) with S5 minimum component height 36% to raw cells. Both
implementations read app/src/ocr/cleanup.json. S8 decides polarity from the cell interior outside the edgeFraction band, before the other cleanup. The interior median (upper middle rank, index n//2) is the paper. strokeTail 0.08 takes the dark and light ranks, floor(n × tail) and floor(n × (1 − tail)). If the light tail is farther from paper than the dark tail by more than polarityMargin 20, invert. If the dark tail wins by that margin, do not. Otherwise invert only when paper is below darkBackground 72. invertBelow is only an off switch: 0 skips polarity and any positive value enables the stroke rule. It is not a gray cutoff. An interior smaller than 16 pixels uses the whole crop. These three cutoffs were picked on the Lexski validation split. Remove projected border lines,
center the selected ink bounds with horizontal padding for narrow strokes,
and return white for empty cells. Only the faint fallback stretches contrast.
Resize the resulting crop to 20 × 20 with Pillow-compatible bilinear filtering,
horizontal then vertical, widening the filter for downsampling and rounding to
uint8 after each pass.
Compute 1 − float32(gray / 255) in float32, so white is 0 and black is 1.
Stack as [N, 20, 20, 1] in row-major order.

## Output

One reading per crop in input order. The highest softmax score selects blank
(class 0) or a Sudoku digit (1–9). Confidence is that score in [0, 1]. It is
**uncalibrated** and does not guarantee correctness. No review threshold is
applied. The independent style network reads the same 400 normalized values.
Its kind.bin contains little-endian float32 dense layers 400→64→32→3,
each with row-major input-by-output weights then biases. Hidden layers use
ReLU. Softmax order is printed, handwritten, notes. Blank predictions always
return `unknown`. For nonzero digits a strict majority (>0.5, chosen for
abstention) returns `printed` or `handwritten`. Otherwise return `unknown`,
including a notes majority. Style scores are uncalibrated and never change
the digit or its confidence.

## Reproduction

From the repository root with the S2 dependencies installed, run
`tensorflow/.venv/bin/python -B eval/test_parity.py` to regenerate
`app/src/ocr/parity.json` using training's `cell()` and NumPy normalization.
The fixtures include grayscale and RGBA textures, faint pencil, a grid contact,
a thin one, that same one inverted, small candidate notes and scattered specks. The Vitest test allows absolute error 1e-7 per
element for float32 rounding. Run `node eval/check_parity.mjs` with Node 26.8.1
for exact input float32 comparison, NumPy style probability agreement within 1e-5 and local model loading and batching checks.
These checks measure preprocessing agreement, not photo accuracy.
