# Closeout and restart point (16 December 2026)

The project was paused by the Product Owner after launch. No agents are running.

## What's true now
- **Live:** https://finkrishna.github.io/Sudoku/. GitHub Actions deploys it on every push to `master`.
  `master` and `integration` are at the same commit.
- **Flow:** take or upload a photo → grid detection (G7/G8) → line-aware cell cutting (G9) →
  digits-v2 reader (S2–S8) → review grid (cells read with confidence below 0.77 are highlighted;
  every cell is editable; conflicts are flagged) → DLX solve (unique / none / multiple).
- **Live preview:** the original atomic14 AR demo, labelled experimental. It has no review step
  and uses the old printed-only model.
- **Feedback:** the in-app "Report a problem" link opens the GitHub issue form
  (`.github/ISSUE_TEMPLATE/bug_report.yml`).
- **Credits:** `ACKNOWLEDGEMENTS.md`.

## Measured, on the Lexski CC0 held-out test set of 200 images
| Full app path | Boards perfect | Cell errors |
|---|---|---|
| All | about 121/200 | about 11% |
| Paper photos (31) | 2/31 | about 14% |
| Screenshots (169) | 119/169 | about 11% |

The Product Owner's own screenshot (`user-01`, kept local and not in the repo) reads **81/81**.
Paper photos remain the weakest case.

## Not shipped, kept on branches for the record
- `grok/11-align-window`: a wider outer-line search and a higher bow cap. It was better on the
  held-out test, but it failed the "no val regressions" gate because 4 val photos got worse.
  Investigate why those photos lose the line fit before retrying.
- `sol/09-digit-detector`: pipeline v2, the read-anywhere detector. It was rejected because,
  with the same imperfect corners, it made 7,278 errors against 2,897 for the current reader.

## Restart notes
- Measure with `cd app && npm run eval:real -- <val|test>`. The dataset is expected at
  `.scratch/lexski`; see `app/scripts/README.md`. Develop on val and run test once.
- Agents: **Grok only**. The Product Owner retired Codex for this project because of usage.
  Run one Grok session at a time. Headless Grok must keep scratch files in `.scratch/`, write
  helper scripts as files, and run one simple command per call. It doesn't push; the PM commits
  and pushes.
- The best next lever, if the work resumes: real photos of handwritten paper puzzles, used as
  regression cases.
- Open decision for the Product Owner: whether to purge the unlicensed upstream fonts
  (`win.zip`, `vi.zip`) from git history, which would require a force-push.
