# Grok — backlog 1 (app track)

Worktree: `/Users/krishnaiyer/AI/Sudoku`. Read `docs/AGENT_RULES.md` and `docs/PRODUCT_BRIEF.md`
first. You own `app/**` **except** `app/src/ocr/**` and `app/public/models/**` (Sol's) and
`app/src/ocr/types.ts` (the PM's contract). You may *import* `app/src/ocr/types.ts`.
Baseline: the upstream repo has no meaningful test suite (`App.test.tsx` is the CRA default).
Report its state when you begin.

## G1 — `grok/01-modernize` (already checked out; rebase it onto `origin/master` first)
Move `app/` from CRA 3.4 to **Vite + React 18 + TypeScript 5 + `@tensorflow/tfjs` 4.x**, with the
WASM backend wired the Vite way. Use **npm** (delete `yarn.lock` and commit `package-lock.json`)
and **Vitest** for tests. Remove `react-app-rewired` and the service worker.
- Upstream behaviour must survive: live webcam AR on `localhost` still detects and solves a printed
  puzzle. If you can't exercise the camera, say `NOT TESTED` and explain why.
- **DoD:** `npm ci && npm run build && npm test` all pass. Report the build output size (JS, WASM
  and model) from the actual build.
- Record the exact pinned versions in your report. Sol will target your `@tensorflow/tfjs` version.

## G2 — `grok/02-solver` (off G1)
Create a pure module `app/src/sudoku/` with no DOM and no TF:
- `validate(grid) → Conflict[]`, giving the row, column or box and the cells involved;
- `solve(grid) → { status: "solved" | "no_solution" | "multiple_solutions" | "invalid_input", solution? }`,
  reusing the upstream DLX solver (it lives at `augmentedReality/solver/sudokuSolver.ts`). It must
  stop after finding 2 solutions so it can report "multiple". Grid: 81 numbers in row-major order,
  0 = blank.
- Tests must cover:
  - a puzzle with a known published solution;
  - a 17-clue puzzle;
  - a puzzle known to be hard;
  - an input that already has a conflict;
  - an unsolvable input with no direct conflict;
  - an input with multiple solutions;
  - a fully solved valid grid.
- Report the measured solve time on the hard puzzle, saying how you measured it.

## G3 — `grok/03-photo-pipeline` (off G2)
Add a still-image path: `File` → `createImageBitmap(file, { imageOrientation: "from-image" })`
(this honours EXIF rotation) → the existing threshold, corner and homography steps → **81 cell crops** →
a `CellRecognizer` (see `app/src/ocr/types.ts`) → `{ cells: CellReading[], crops: ImageData[], corners }`.
- Implement `app/src/recognition/upstreamRecognizer.ts`. It wraps the existing printed-digit model
  and blank detection (from `extractBoxes`) behind the `CellRecognizer` interface, with
  `kind: "unknown"`. Pick the recognizer through one config point, so Sol's model can be swapped in
  later.
- If no grid is found, return a typed error, never an empty grid.
- **Automated test:** run the pipeline in Vitest (node-canvas or a similar library is fine) on at
  least one committed image file. Assert that a grid is found and that 81 crops are produced. A
  synthetic rendered puzzle is acceptable as the fixture, but label it synthetic.
- Real handwritten photos may appear at `/Users/krishnaiyer/AI/Sudoku-photos/`, which is outside
  the repo. Do **not** commit those photos. You may run the pipeline on them and report the
  grid-detection rate (found / total). Recognition accuracy belongs to Sol's track.

## G4 — `grok/04-review-ui` (off G3)
Build a mobile-first single page:
- an upload or camera button (`<input type="file" accept="image/*" capture="environment">`);
- the **review grid**;
- a Solve button.

On the review grid:
- every cell is editable by tapping it, then choosing 1–9 or clear from a number pad;
- low-confidence cells are highlighted. The threshold is a **named, configurable** constant marked
  as picked;
- printed and handwritten digits are styled differently when `kind` is known;
- conflicts from `validate()` are highlighted live;
- after Solve, solved digits look visibly different from the digits that were read;
- the no-solution, multiple-solution and conflict states each show a plain-language message;
- show the original photo with the detected grid outline, so the user can sanity-check detection.

Keep the live AR webcam mode reachable behind a secondary link (it's a non-goal, but don't delete
it). Add component tests for edit, conflict highlighting and each solve status.

## G5 — `grok/05-static-build` (off G4)
- Configure a static production build that works under a sub-path (GitHub Pages style `base`).
- Add a **headless smoke test** (Playwright) against `vite preview`. It loads the page, uploads the
  G3 fixture image, and asserts that the review grid renders with 81 cells and no console errors.
- **Do not deploy anything.** Deploying is a PM / Product Manager gate.
