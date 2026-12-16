import type { CSSProperties } from "react";
import type { CellReading, DigitKind } from "../ocr/types";
import { isLowConfidence } from "./confidence";

export type ReviewCell = {
  digit: number;
  confidence: number;
  kind: DigitKind;
  /** True after the person changes the cell. Their digit is not a model reading. */
  edited: boolean;
};

export type DigitRole = "empty" | "read" | "solved";

export function readingsToCells(readings: readonly CellReading[]): ReviewCell[] {
  if (readings.length !== 81) {
    throw new Error(`Expected 81 cell readings and received ${readings.length}`);
  }
  return readings.map((reading, index) => {
    if (!Number.isInteger(reading.digit) || reading.digit < 0 || reading.digit > 9) {
      throw new Error(
        `Cell ${index + 1} was ${String(reading.digit)}, not a digit from 0 to 9`
      );
    }
    return {
      digit: reading.digit,
      confidence: reading.confidence,
      kind: knownKind(reading.kind),
      edited: false,
    };
  });
}

export function knownKind(kind: DigitKind): DigitKind {
  if (kind === "printed" || kind === "handwritten" || kind === "unknown") return kind;
  return "unknown";
}

export function withUserDigit(cell: ReviewCell, digit: number): ReviewCell {
  return { ...cell, digit, edited: true, kind: "unknown" };
}

export function shownDigit(cell: ReviewCell, solutionDigit: number | undefined): {
  digit: number;
  role: DigitRole;
} {
  if (solutionDigit !== undefined && cell.digit === 0) {
    return { digit: solutionDigit, role: "solved" };
  }
  if (cell.digit === 0) return { digit: 0, role: "empty" };
  return { digit: cell.digit, role: "read" };
}

export function cellIsLowConfidence(cell: ReviewCell, threshold: number): boolean {
  if (cell.edited) return false;
  return isLowConfidence(cell.confidence, threshold);
}

export function cellStyle(options: {
  role: DigitRole;
  kind: DigitKind;
  lowConfidence: boolean;
  conflict: boolean;
}): CSSProperties {
  const style: CSSProperties = {};
  if (options.role === "solved") {
    style.fontStyle = "italic";
    style.fontWeight = 500;
    style.color = "#0b6e4f";
  } else if (options.role === "read" && options.kind === "printed") {
    style.fontFamily = 'Georgia, "Times New Roman", serif';
    style.fontWeight = 700;
  } else if (options.role === "read" && options.kind === "handwritten") {
    style.fontFamily = '"Segoe Script", "Comic Sans MS", cursive';
    style.fontWeight = 600;
  } else {
    style.fontWeight = 600;
  }
  if (options.conflict) {
    style.backgroundColor = "#ffd9d6";
    style.boxShadow = "inset 0 0 0 2px #c62828";
  } else if (options.lowConfidence) {
    style.backgroundColor = "#fff4d6";
    style.boxShadow = "inset 0 0 0 3px #c4840a";
  }
  return style;
}

export function cellLabel(options: {
  row: number;
  col: number;
  digit: number;
  role: DigitRole;
  lowConfidence: boolean;
  conflict: boolean;
}): string {
  const parts = [
    `Row ${options.row + 1}`,
    `column ${options.col + 1}`,
    options.digit === 0 ? "blank" : String(options.digit),
  ];
  if (options.role === "read") parts.push("read");
  if (options.role === "solved") parts.push("solved");
  if (options.lowConfidence) parts.push("low confidence");
  if (options.conflict) parts.push("conflict");
  return parts.join(", ");
}
