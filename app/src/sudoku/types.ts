/** 0-based cell on the 9×9 board. */
export type CellRef = {
  row: number;
  col: number;
};

export type Unit = "row" | "column" | "box";

/**
 * A digit that already occurs more than once inside one row, column, or box.
 * `index` is 0-based. Boxes are numbered left-to-right, top-to-bottom.
 * `cells` lists every cell in that unit holding `digit`, in row-major order.
 */
export type Conflict = {
  unit: Unit;
  index: number;
  digit: number;
  cells: CellRef[];
};

export type SolveStatus =
  | "solved"
  | "no_solution"
  | "multiple_solutions"
  | "invalid_input";

export type SolveResult = {
  status: SolveStatus;
  /**
   * The completed 81-cell row-major grid. Present only when `status` is
   * "solved". Omitted for every other status so a guess is never returned
   * as if it were the solution.
   */
  solution?: number[];
};
