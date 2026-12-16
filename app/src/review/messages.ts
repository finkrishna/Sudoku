import type { Conflict, SolveStatus } from "../sudoku";

const BOX_NAMES = [
  "The top-left box",
  "The top-middle box",
  "The top-right box",
  "The middle-left box",
  "The center box",
  "The middle-right box",
  "The bottom-left box",
  "The bottom-middle box",
  "The bottom-right box",
];

function placeName(conflict: Conflict): string {
  if (conflict.unit === "row") return `Row ${conflict.index + 1}`;
  if (conflict.unit === "column") return `Column ${conflict.index + 1}`;
  return BOX_NAMES[conflict.index] ?? `Box ${conflict.index + 1}`;
}

/** Plain-language list of direct row, column, and box clashes. Null when there are none. */
export function conflictSummary(conflicts: readonly Conflict[]): string | null {
  if (conflicts.length === 0) return null;
  const details = conflicts.map(
    (conflict) => `${placeName(conflict)} has more than one ${conflict.digit}`
  );
  return `Conflict. ${details.join(". ")}.`;
}

export function solveStatusMessage(
  status: SolveStatus,
  grid: readonly number[],
  conflicts: readonly Conflict[]
): string {
  switch (status) {
    case "solved":
      return grid.some((digit) => digit === 0)
        ? "Solved. Digits that were empty are filled in and shown in the solved style."
        : "Solved. Every digit was already on the grid.";
    case "no_solution":
      return "No solution. These digits cannot be completed. Correct a cell and try again.";
    case "multiple_solutions":
      return "More than one solution. Enter another digit you can read so only one answer remains.";
    case "invalid_input":
      return conflicts.length > 0
        ? "Can't solve this grid. Fix the conflicts first. Nothing was filled in."
        : "This grid is not a valid board, so it was not solved.";
  }
}
