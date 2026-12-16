# Product brief — Sudoku photo solver

Owner: Product Manager (human). Maintained by: PM (Claude). Last updated: 2026-12-16.

## User outcome
A person takes a photo, or uploads a scan, of a **partially solved** Sudoku. Most of the filled-in
digits are **handwritten**. Without installing anything, the browser reads the grid, lets them
confirm what it read, and shows the solution.

## Smallest end-to-end flow (the MVP)
1. Open the web page on a phone or desktop. There is no install and no account.
2. **Upload a photo or scan**, or take one with the phone camera through `<input type="file" capture>`.
3. The app finds the grid, straightens it and reads all 81 cells. Each cell is blank or holds a
   digit from 1 to 9. Where possible, each digit is tagged **printed (a given)** or **handwritten
   (a user entry)**.
4. A **review grid** shows what was read. Low-confidence cells are highlighted, and the user can
   correct any cell by tapping it.
5. The app checks the grid against the rules. **Conflicts** (two of the same digit in a row, column
   or box) are flagged, along with the offending cells. A partly solved puzzle can contain the user's
   own mistakes.
6. Solve. Show the solution, with solved digits visually distinct from the ones already read. If
   the puzzle has no solution, or more than one, say so plainly and never invent one.

## Non-goals (for now)
- Live AR webcam overlay. The upstream app had it. We keep the code, but it is not the MVP path.
- Hints, step-by-step human-style solving, accounts, cloud storage, a native app.
- Puzzle sizes other than 9×9, and Sudoku variants.

## Everything runs client-side
No server-side inference. Images never leave the device. Static hosting only (for example GitHub
Pages). **The PM asks the Product Manager before any public deploy.**

## Key risk (critical path)
The upstream digit model (`app/public/tfjs_model`) was trained **only on printed fonts**.
Handwritten digits are the main input. Reading handwriting accurately is the critical path, and
the review grid (step 4) is the safety net, never a substitute for it.

## Base
Forked from [atomic14/ar-browser-sudoku](https://github.com/atomic14/ar-browser-sudoku) (CC0). It
does grid detection and homography in pure TypeScript, OCR with TF.js, and solves with a DLX
(Algorithm X) solver.
Its dependencies date from 2020 (CRA 3.4, React 16, TF.js 2, TS 3.7).

## Workstreams and file ownership
| Track | Agent | Owns (may edit) | Must not edit |
|---|---|---|---|
| App: modernize, upload, review UI, solver, validation | **Grok** | `app/**` except the paths Sol owns | `tensorflow/**`, `app/public/models/**`, `app/src/ocr/**`, `docs/MODEL_*` |
| OCR: handwriting-capable model, evaluation | **Sol** | `tensorflow/**`, `eval/**`, `app/public/models/**`, `app/src/ocr/**`, `docs/MODEL_*` | everything else under `app/` |
| Integration, docs, `master` | PM | `docs/PRODUCT_BRIEF.md`, `docs/AGENT_RULES.md`, `docs/briefs/**`, `BUS_PROTOCOL.md`, `master` | — |

**Contract between the tracks:** `docs/MODEL_CONTRACT.md` (owned by Sol) specifies the model's
input (cell crop size, preprocessing, normalisation), its outputs (classes, confidence, and the
printed/handwritten flag if present) and a TypeScript entry point in `app/src/ocr/`. Grok's
pipeline calls that entry point. Until it exists, Grok uses the upstream model through an
adapter with the same signature.
