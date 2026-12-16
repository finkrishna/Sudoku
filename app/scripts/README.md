# App scripts

## `npm run eval:real -- <split>`

End-to-end cell errors for the still-image path (`readPuzzlePhoto` plus digits-v2).
`<split>` is `train`, `val`, or `test`.

```bash
cd app
npm run eval:real -- val
npm run eval:real -- val ../.scratch/g9/after-val.json
```

The optional second argument is an output JSON path. The same JSON is printed.

`REAL_DATA` is the dataset root. It defaults to `../.scratch/lexski`, resolved from the app directory. That directory is local and is not committed. The script reads `<REAL_DATA>/data/<split>/metadata.jsonl` and the images named there. If `<REAL_DATA>/kind_labels.json` exists, its `<split>` object labels each file `photo` or `screenshot`. Files with no label are `unlabelled`.

`LIMIT`, when set to an integer, scores only the first N rows. Leave it unset for a reported run.

`ALIGN_LOG`, when set to a path, writes one JSON object per image (file, kind, errors, cut mode, max deviation, line scores). It does not change the summary JSON. Leave it unset for a reported run.

The JSON shape matches the G8 pipeline metric: `split`, `dataset`, `truth`, `path`, `threshold`, `n`, `all`, and `byKind`. Each bucket has `n`, `notFound`, `cellErrors`, `cells`, `boards0`, `boards1`, `boards2plus`, `flagged`, and `flaggedErrors`. `threshold` is `LOW_CONFIDENCE_THRESHOLD` from `app/src/review/confidence.ts`. A cell is flagged when its confidence is missing or below that value. Truth is the Lexski rule: a solved cell is its digit, and an unsolved cell is blank.

`decode_rgba.py` is the reader for those images. It applies EXIF orientation and streams RGBA frames. It does not write the dataset.

The recognizer weights are loaded from `app/public/models/digits-v2/`. This script does not train and does not modify that model.
