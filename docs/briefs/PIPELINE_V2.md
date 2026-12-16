# Pipeline v2: isolate → read → place

Product Owner direction (16 Dec 2026): strip everything that isn't the puzzle *before* reading,
then treat reading and placement as two separate problems. Digit reading is close to solved;
**placement in the grid is what fails.**

Motivating failure, case `user-01`: a clean printed screenshot with a white margin, a faint frame
and an overlaid "›" carousel button. The detector took the image frame as the grid, so the edge
cells were cut offset. Grid-line remnants were then read as "1", and edge digits were dropped
(18 of 81 cells wrong). A clean printed grid must read **81/81**.

## Stages and ownership

| Stage | Owner | Input → output |
|---|---|---|
| 1. **ISOLATE** | App track (Grok) | Photo → a perspective-corrected image of *only* the grid, plus the fitted 10 + 10 grid lines (curved allowed). Outside the grid, everything (margins, frames, UI chrome, overlay buttons, page text) is cropped away or masked to the background. Masked-out regions are reported for debugging. |
| 2. **READ** | OCR track (Codex/Sol) | Isolated image → `DigitDetection[]`: every digit-like mark, with box, digit, confidence, kind and size (main / small). It finds marks anywhere (connected components plus the digits-v2 classifier, or better) and **never reports grid lines as digits**. Contract: `DigitDetector` in `app/src/ocr/types.ts`. |
| 3. **PLACE** | App track (Grok) | Lines + detections → the 81-cell grid. Each main-size detection goes to the cell containing its ink centre. Small marks are candidates, so the cell reads blank. When lines are weak, infer the lattice from the regular spacing of the digit centres. Conflicts (two main digits in one cell, or a digit straddling a line) are flagged low-confidence and never silently resolved. |

The output still feeds the existing review UI as `CellReading[81]`. The v1 path (cut 81 cells,
then classify) stays selectable behind `config.ts`, so v1 and v2 can be A/B'd.

## Acceptance

- **Measured with `npm run eval:real`:** use val for development, and run test **once**. Report
  all / photo / screenshot, boards 0/1/2+, and cell errors, for both v1 and v2.
- **Regression cases:** `user-01` must be 81/81. Local cases live in
  `/Users/krishnaiyer/AI/Sudoku-photos/user/*.png` with `.json` truth; they're never committed. Build
  a **synthetic public lookalike** (margin + frame + overlay button + UI text) as a committed
  fixture.
- **Promotion:** v2 replaces v1 as the default only if it is no worse on test overall *and*
  photo-only.

## Not in scope (Product Owner decision needed)
- Cloud OCR or vision models. These are very accurate, but they send the user's photo off the
  device, which breaks the privacy promise in the README. An opt-in "cloud read" mode would need an
  explicit Product Owner decision on privacy, cost and provider.
- Tesseract.js as a second opinion for *printed* digits only. It's Apache-2.0, but the language
  data adds about 2–10 MB to the download. The OCR track may evaluate it offline and report; adding
  it needs PM approval.
