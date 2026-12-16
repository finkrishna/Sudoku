/**
 * OCR contract between the app pipeline (Grok) and the digit model (Sol).
 * Owned by the PM. Change it only through a PM-approved brief.
 *
 * The pipeline hands over all 81 cell crops in row-major order (r0c0, r0c1, ... r8c8), already
 * perspective-corrected. The recognizer returns exactly one result per input crop, in the same order.
 */

/** How the digit appears to have been written. Use "unknown" if the model has no such head. */
export type DigitKind = "printed" | "handwritten" | "unknown";

export interface CellReading {
  /** 0 = blank cell, 1-9 = the digit read. */
  digit: number;
  /**
   * The model's probability for `digit`, in [0, 1]. This is not a calibrated accuracy unless
   * MODEL_CONTRACT.md says it has been calibrated.
   */
  confidence: number;
  kind: DigitKind;
  /** Optional top alternatives (digit and probability) for the review UI. */
  alternatives?: { digit: number; confidence: number }[];
}

export interface CellRecognizer {
  /** Human-readable model id, e.g. "upstream-printed-v1" or "digits-v2". Shown in the UI and in reports. */
  readonly id: string;
  /** Load weights and initialise the backend. Must be safe to call more than once. */
  load(): Promise<void>;
  /**
   * @param cells 81 grayscale or RGBA cell crops (any size; the recognizer resizes them itself),
   *              in row-major order.
   * @returns exactly cells.length readings, in the same order.
   */
  recognize(cells: ImageData[]): Promise<CellReading[]>;
}

/* ------------------------------------------------------------------------------------------
 * v2 pipeline: ISOLATE -> READ -> PLACE  (docs/briefs/PIPELINE_V2.md)
 * Stage 2 (READ) is owned by the OCR track; stages 1 (ISOLATE) and 3 (PLACE) by the app track.
 * ------------------------------------------------------------------------------------------ */

/** Axis-aligned box in the coordinates of the image passed to `detect`. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One digit-like mark found anywhere in the isolated grid image. */
export interface DigitDetection extends CellReading {
  /** Tight box around the mark's ink. */
  box: Box;
  /**
   * Relative size class, so placement can tell a solution digit from a small pencil candidate.
   * "main" = a full-height cell digit; "small" = a candidate/corner note; "unsure".
   */
  size: "main" | "small" | "unsure";
}

export interface DigitDetector {
  readonly id: string;
  load(): Promise<void>;
  /**
   * @param image the isolated, perspective-corrected grid (stage 1 output): background and
   *              non-grid clutter already removed or masked to the background colour.
   * @param cellSizeHint approximate cell side in pixels, if stage 1 knows it (else undefined).
   * @returns every digit-like mark found, in any order. Grid lines must NOT be reported as "1".
   */
  detect(image: ImageData, cellSizeHint?: number): Promise<DigitDetection[]>;
}
