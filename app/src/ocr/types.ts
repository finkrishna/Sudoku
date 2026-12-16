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
