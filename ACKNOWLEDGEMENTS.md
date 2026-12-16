# Acknowledgements

This project is built on other people's work. This file lists everything it uses, with the
licence of each item. Versions are the ones pinned and tested in this repository
(December 2026).

## Original project
- **[atomic14/ar-browser-sudoku](https://github.com/atomic14/ar-browser-sudoku)** by atomic14 —
  **CC0-1.0**. This is the fork base. It provided the grid detection (adaptive threshold,
  connected components, corner finding, homography), the original printed-digit TF.js model and
  its training notebooks, the font-rendering data generator, and the Dancing Links solver.
  Write-up: <https://atomic14.com/2020/07/25/browser-ar-sudoku.html>.

## Algorithms
- **Dancing Links / Algorithm X**: Donald E. Knuth, "Dancing Links", *Millennial Perspectives in
  Computer Science*, 2000 ([arXiv:cs/0011047](https://arxiv.org/abs/cs/0011047)). Used for
  solving, and to detect when a puzzle has more than one solution.

## Data
| Source | Licence | How it is used |
|---|---|---|
| **MNIST** handwritten digits: Yann LeCun, Corinna Cortes, Christopher J. C. Burges. Downloaded from the Google-hosted mirror `storage.googleapis.com/cvdf-datasets/mnist/` | **CC BY-SA 3.0** | The *train* split trains the handwriting part of the `digits-v2` model. The *test* split is used only for evaluation. No MNIST images are committed. |
| **Google Fonts** (the `tensorflow/fonts/google.zip` bundle inherited from upstream) | **SIL Open Font License 1.1** or **Apache-2.0**, per family | Printed-digit training data. Whole font families are held out for testing (see `docs/MODEL_CARD.md`). |
| **[Lexski/sudoku-image-recognition](https://huggingface.co/datasets/Lexski/sudoku-image-recognition)** (Hugging Face), the dataset behind [sudoku-ocr.com](https://sudoku-ocr.com) | **CC0-1.0** | Real-image evaluation, and possibly later fine-tuning. Images are not committed; only aggregate numbers are. |
| Test puzzles in `app/src/sudoku/sudoku.test.ts`: the example from the English Wikipedia "Sudoku" article, a 17-clue grid from Gordon Royle's collection of minimal puzzles, and Arto Inkala's 2012 "Everest" puzzle | Puzzle grids, used as test fixtures | Unit tests for the solver. |

## Runtime libraries (shipped to the browser)
| Library | Version | Licence |
|---|---|---|
| [TensorFlow.js](https://github.com/tensorflow/tfjs) (`@tensorflow/tfjs`, `@tensorflow/tfjs-backend-wasm`) | 4.22.0 | Apache-2.0 |
| [React](https://react.dev) / React DOM | 18.3.1 | MIT |
| [math.js](https://mathjs.org) | 7.6.0 | Apache-2.0 |
| [events](https://github.com/browserify/events) | 3.3.0 | MIT |
| [strict-event-emitter-types](https://github.com/bterlson/strict-event-emitter-types) | 2.0.0 | ISC |

## Build and test tools
| Tool | Version | Licence |
|---|---|---|
| [Vite](https://vite.dev) and `@vitejs/plugin-react` | 6.4.6 / 4.7.0 | MIT |
| [TypeScript](https://www.typescriptlang.org) | 5.9.3 | Apache-2.0 |
| [Vitest](https://vitest.dev) | 4.1.12 | MIT |
| [Playwright](https://playwright.dev) (`@playwright/test`) | 1.66.0 | Apache-2.0 |
| [Testing Library](https://testing-library.com) (`@testing-library/react`, `@testing-library/jest-dom`) | 16.3.3 / 6.9.1 | MIT |
| [jsdom](https://github.com/jsdom/jsdom) | 26.1.0 | MIT |
| [esbuild](https://esbuild.github.io) (used by the evaluation scripts) | 0.25.x | MIT |
| [NumPy](https://numpy.org) | 1.26.4 | BSD-3-Clause |
| [Pillow](https://python-pillow.org) | 11.3.0 | MIT-CMU (HPND) |
| DefinitelyTyped `@types/*` | various | MIT |

## Hosting
- [GitHub Pages](https://pages.github.com) and GitHub Actions host and deploy the site.
- [Hugging Face](https://huggingface.co) hosts the real-image evaluation dataset.

## How this was built
The product owner directed development. The code, models and evaluations were produced by AI
coding agents: **Grok** (xAI) built the app track, **Codex** (OpenAI) built the OCR and evaluation
track, and **Claude** (Anthropic) acted as project manager, reviewer and integrator. Every
accepted result was independently re-run before merging. See `docs/` for briefs, rules and the
model card.

## Not redistributed
The upstream repository also contained `tensorflow/fonts/win.zip` (commercial Adobe and
Microsoft fonts) and `tensorflow/fonts/vi.zip` (fonts of unverified licence). They were never
used to train this project's models, and they were removed from this fork's tree because
their redistribution licences could not be confirmed.
