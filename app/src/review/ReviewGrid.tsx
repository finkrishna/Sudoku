import type { Conflict } from "../sudoku";
import { LOW_CONFIDENCE_THRESHOLD } from "./confidence";
import {
  cellIsLowConfidence,
  cellLabel,
  cellStyle,
  shownDigit,
  type ReviewCell,
} from "./cells";

type Props = {
  cells: readonly ReviewCell[];
  conflicts: readonly Conflict[];
  solution: readonly number[] | null;
  selected: number | null;
  onSelect: (index: number) => void;
  lowConfidenceThreshold?: number;
};

export default function ReviewGrid({
  cells,
  conflicts,
  solution,
  selected,
  onSelect,
  lowConfidenceThreshold = LOW_CONFIDENCE_THRESHOLD,
}: Props) {
  const conflictIndexes = new Set<number>();
  for (const conflict of conflicts) {
    for (const cell of conflict.cells) {
      conflictIndexes.add(cell.row * 9 + cell.col);
    }
  }

  return (
    <div className="review-grid" role="group" aria-label="Sudoku review">
      {cells.map((cell, index) => {
        const row = Math.floor(index / 9);
        const col = index % 9;
        const solutionDigit =
          solution && solution.length === 81 ? solution[index] : undefined;
        const view = shownDigit(cell, solutionDigit);
        const lowConfidence = cellIsLowConfidence(cell, lowConfidenceThreshold);
        const conflict = conflictIndexes.has(index);
        const classes = ["cell"];
        if (selected === index) classes.push("is-selected");
        if (conflict) classes.push("is-conflict");
        if (lowConfidence) classes.push("is-low-confidence");
        if (view.role === "solved") classes.push("is-solved");
        if (view.role === "read") classes.push(`kind-${cell.kind}`);
        return (
          <button
            key={index}
            type="button"
            className={classes.join(" ")}
            data-row={row}
            data-col={col}
            data-digit-role={view.role}
            data-kind={cell.kind}
            data-low-confidence={lowConfidence ? "true" : "false"}
            data-conflict={conflict ? "true" : "false"}
            aria-pressed={selected === index}
            aria-invalid={conflict || undefined}
            aria-label={cellLabel({
              row,
              col,
              digit: view.digit,
              role: view.role,
              lowConfidence,
              conflict,
            })}
            style={cellStyle({
              role: view.role,
              kind: cell.kind,
              lowConfidence,
              conflict,
            })}
            onClick={() => onSelect(index)}
          >
            {view.digit === 0 ? "" : view.digit}
          </button>
        );
      })}
    </div>
  );
}
