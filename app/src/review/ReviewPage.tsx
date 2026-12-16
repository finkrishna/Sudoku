import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { CornerPoints } from "../augmentedReality/imageProcessing/getCornerPoints";
import type { CellRecognizer } from "../ocr/types";
import { loadRecognizer as defaultLoadRecognizer } from "../recognition/config";
import {
  GRID_NOT_FOUND_MESSAGE,
  GridNotFoundError,
  readPuzzlePhoto as defaultReadPuzzlePhoto,
  type PhotoRead,
} from "../recognition/photoPipeline";
import { solve, validate, type Conflict, type SolveResult } from "../sudoku";
import { LOW_CONFIDENCE_THRESHOLD } from "./confidence";
import { readingsToCells, withUserDigit, type ReviewCell } from "./cells";
import { conflictSummary, solveStatusMessage } from "./messages";
import NumberPad from "./NumberPad";
import PhotoOutline from "./PhotoOutline";
import ReviewGrid from "./ReviewGrid";
import "./review.css";

type Props = {
  loadRecognizer?: typeof defaultLoadRecognizer;
  readPuzzlePhoto?: typeof defaultReadPuzzlePhoto;
  initialRead?: PhotoRead;
  /** Defaults to LOW_CONFIDENCE_THRESHOLD. */
  lowConfidenceThreshold?: number;
};

async function outlineBitmap(file: Blob): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== "function") {
    throw new Error("This browser could not draw the photo.");
  }
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

function stopUsing(bitmap: ImageBitmap | null) {
  bitmap?.close();
}

export default function ReviewPage({
  loadRecognizer = defaultLoadRecognizer,
  readPuzzlePhoto = defaultReadPuzzlePhoto,
  initialRead,
  lowConfidenceThreshold = LOW_CONFIDENCE_THRESHOLD,
}: Props) {
  const loadRef = useRef(loadRecognizer);
  loadRef.current = loadRecognizer;
  const pendingRecognizer = useRef<Promise<CellRecognizer> | null>(null);
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const requestId = useRef(0);

  const [modelId, setModelId] = useState<string | null>(null);
  const [readerPhase, setReaderPhase] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [outlineError, setOutlineError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cells, setCells] = useState<ReviewCell[] | null>(() => {
    if (!initialRead) return null;
    return readingsToCells(initialRead.cells);
  });
  const [corners, setCorners] = useState<CornerPoints | null>(initialRead?.corners ?? null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [solveResult, setSolveResult] = useState<SolveResult | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);

  function replaceBitmap(next: ImageBitmap | null) {
    const previous = bitmapRef.current;
    if (previous && previous !== next) stopUsing(previous);
    bitmapRef.current = next;
    setBitmap(next);
  }

  function ensureRecognizer() {
    if (!pendingRecognizer.current) {
      pendingRecognizer.current = loadRef
        .current()
        .then(async (recognizer) => {
          await recognizer.load();
          return recognizer;
        })
        .then(
          (recognizer) => {
            setModelId(recognizer.id);
            setReaderPhase("ready");
            return recognizer;
          },
          (loadError: unknown) => {
            pendingRecognizer.current = null;
            throw loadError;
          }
        );
    }
    return pendingRecognizer.current;
  }

  useEffect(() => {
    let cancelled = false;
    ensureRecognizer().catch((loadError: unknown) => {
      if (cancelled) return;
      setReaderPhase("error");
      const message = loadError instanceof Error ? loadError.message : String(loadError);
      setError(`Could not load the recognizer. ${message}`);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function readFile(file: Blob) {
    const id = requestId.current + 1;
    requestId.current = id;
    setBusy(true);
    setError(null);
    setOutlineError(null);
    setSolveResult(null);
    setSolveError(null);
    try {
      const recognizer = await ensureRecognizer();
      const photo = await readPuzzlePhoto(file, { recognizer });
      let nextBitmap: ImageBitmap | null = null;
      let nextOutlineError: string | null = null;
      try {
        nextBitmap = await outlineBitmap(file);
      } catch (outlineFailure: unknown) {
        nextOutlineError =
          outlineFailure instanceof Error ? outlineFailure.message : String(outlineFailure);
      }
      if (id !== requestId.current) {
        nextBitmap?.close();
        return;
      }
      setCells(readingsToCells(photo.cells));
      setCorners(photo.corners);
      setOutlineError(nextOutlineError);
      replaceBitmap(nextBitmap);
      setSelected(null);
    } catch (readError: unknown) {
      if (id !== requestId.current) return;
      setCells(null);
      setCorners(null);
      replaceBitmap(null);
      setSelected(null);
      if (readError instanceof GridNotFoundError) {
        setError(GRID_NOT_FOUND_MESSAGE);
      } else {
        const message = readError instanceof Error ? readError.message : String(readError);
        setError(message);
      }
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void readFile(file);
  }

  function onDigit(digit: number) {
    if (selected === null) return;
    setCells((current) => {
      if (!current) return current;
      const next = current.slice();
      next[selected] = withUserDigit(next[selected], digit);
      return next;
    });
    setSolveResult(null);
    setSolveError(null);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (selected === null) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select")) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        onDigit(Number(event.key));
        return;
      }
      if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        onDigit(0);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function onSolve() {
    if (!cells) return;
    const grid = cells.map((cell) => cell.digit);
    try {
      setSolveResult(solve(grid));
      setSolveError(null);
    } catch (failure: unknown) {
      setSolveResult(null);
      setSolveError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  const grid = cells ? cells.map((cell) => cell.digit) : null;
  let conflicts: Conflict[] = [];
  let validateError: string | null = null;
  if (grid) {
    try {
      conflicts = validate(grid);
    } catch (failure: unknown) {
      validateError = failure instanceof Error ? failure.message : String(failure);
    }
  }
  const conflictText = conflictSummary(conflicts);
  const solveText =
    solveResult && grid ? solveStatusMessage(solveResult.status, grid, conflicts) : null;
  const solution = solveResult?.status === "solved" ? (solveResult.solution ?? null) : null;

  return (
    <main className="review">
      <h1>Check this Sudoku</h1>
      <p className="lede">
        Take a photo or upload a picture of the puzzle. Correct any digit, then solve.
      </p>
      <label className="upload">
        Take a photo or upload
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={onFileChange}
          disabled={busy}
        />
      </label>
      {readerPhase === "loading" ? <p className="hint">Loading reader…</p> : null}
      {modelId ? <p className="model-id">Recognizer: {modelId}</p> : null}
      <p>
        <a className="secondary-link" href="#live">
          Live preview of results
        </a>
        <br />
        <span className="hint">
          Experimental: solves instantly from the camera feed, with no review step, and doesn't
          always read the grid correctly. For reliable results, use Take a photo or upload.
        </span>
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {busy ? <p className="hint">Reading the photo…</p> : null}
      {bitmap && corners ? <PhotoOutline bitmap={bitmap} corners={corners} /> : null}
      {outlineError ? <p role="alert">{outlineError}</p> : null}
      {cells ? (
        <>
          <h2>Review</h2>
          <div className="status" role="status">
            {conflictText ? <p>{conflictText}</p> : null}
            {solveText ? <p>{solveText}</p> : null}
            {solveError ? <p>{solveError}</p> : null}
            {validateError ? <p>{validateError}</p> : null}
            {!conflictText && !solveText && !solveError && !validateError ? (
              <p>Tap a cell, then choose a digit. Conflicts show up as you edit.</p>
            ) : null}
          </div>
          {selected !== null ? (
            <p className="hint">
              Editing row {Math.floor(selected / 9) + 1}, column {(selected % 9) + 1}.
            </p>
          ) : null}
          <ReviewGrid
            cells={cells}
            conflicts={conflicts}
            solution={solution}
            selected={selected}
            onSelect={setSelected}
            lowConfidenceThreshold={lowConfidenceThreshold}
          />
          <ul className="legend">
            <li>Amber cells are ones the reader was unsure about.</li>
            <li>Red cells break a row, column, or box.</li>
            <li>Italic green digits were filled in by the solver.</li>
            <li>Printed digits use a serif face. Handwritten digits use a script face, when the reader knows which.</li>
          </ul>
          <div className="action-bar">
            {selected !== null ? <NumberPad onDigit={onDigit} /> : null}
            <button type="button" className="solve" onClick={onSolve} disabled={busy}>
              Solve
            </button>
          </div>
        </>
      ) : (
        <p className="hint">The grid appears here after a photo is read.</p>
      )}
      <footer className="credits">
        <a href="https://github.com/finkrishna/Sudoku/issues/new?template=bug_report.yml">
          Report a problem
        </a>
        {" · "}
        <a href="https://github.com/finkrishna/Sudoku/blob/master/ACKNOWLEDGEMENTS.md">Credits</a>
      </footer>
    </main>
  );
}
