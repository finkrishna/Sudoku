import SudokuSolver from "../augmentedReality/solver/sudokuSolver";
import type { SolveResult } from "./types";
import { isWellFormedGrid, validate } from "./validate";

/**
 * Search the upstream dancing-links matrix for at most `limit` solutions.
 * `SudokuSolver.search` stops at the first one and is what the webcam path
 * calls; this loop uses the same cover / uncover steps and then restores
 * the matrix. Known clues are already on `solver.solution` via `setNumber`.
 */
function searchUpTo(
  solver: SudokuSolver,
  limit: number,
  depth: number,
  found: { count: number; first: number[] | null }
): void {
  if (found.count >= limit) {
    return;
  }
  // Same guard as SudokuSolver.search. A 9×9 placement is at most 81 deep.
  if (depth > 100) {
    throw new Error("too deep - giving up");
  }
  if (solver.columnRoot.right === solver.columnRoot) {
    found.count += 1;
    if (found.first === null) {
      found.first = readGrid(solver);
    }
    return;
  }
  const column = solver.getSmallestColumn();
  solver.cover(column);
  for (
    let row = column.down;
    row !== column && found.count < limit;
    row = row.down
  ) {
    solver.solution.push(row);
    for (let right = row.right; right !== row; right = right.right) {
      solver.cover(right.column);
    }
    searchUpTo(solver, limit, depth + 1, found);
    for (let left = row.left; left !== row; left = left.left) {
      solver.uncover(left.column);
    }
    solver.solution.pop();
  }
  solver.uncover(column);
}

function readGrid(solver: SudokuSolver): number[] {
  const grid = new Array<number>(81).fill(0);
  for (const node of solver.solution) {
    const guess = node.guess;
    if (!guess) {
      throw new Error("DLX solution node has no guess");
    }
    const index = guess.y * 9 + guess.x;
    if (grid[index] !== 0) {
      throw new Error("DLX solution wrote two digits into one cell");
    }
    grid[index] = guess.entry;
  }
  return grid;
}

function completed(input: readonly number[], solution: readonly number[]): boolean {
  if (solution.length !== 81) {
    return false;
  }
  for (let i = 0; i < 81; i++) {
    const digit = solution[i];
    if (!Number.isInteger(digit) || digit < 1 || digit > 9) {
      return false;
    }
    if (input[i] !== 0 && solution[i] !== input[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Solve a row-major 81-cell grid. 0 is blank.
 * Stops after two solutions so a board with more than one completion is
 * reported as `multiple_solutions` and no grid is returned.
 */
export function solve(grid: readonly number[]): SolveResult {
  if (!isWellFormedGrid(grid)) {
    return { status: "invalid_input" };
  }
  if (validate(grid).length > 0) {
    return { status: "invalid_input" };
  }

  const solver = new SudokuSolver();
  for (let index = 0; index < 81; index++) {
    const digit = grid[index];
    if (digit === 0) {
      continue;
    }
    // setNumber(x, y, entry): x is the column, y is the row, entry is digit - 1.
    solver.setNumber(index % 9, Math.floor(index / 9), digit - 1);
  }

  const found = { count: 0, first: null as number[] | null };
  searchUpTo(solver, 2, 0, found);

  if (found.count === 0) {
    return { status: "no_solution" };
  }
  if (found.count >= 2) {
    return { status: "multiple_solutions" };
  }
  if (!found.first || !completed(grid, found.first)) {
    throw new Error("DLX reported one solution but the grid was incomplete");
  }
  if (validate(found.first).length > 0) {
    throw new Error("DLX reported one solution that still has a conflict");
  }
  return { status: "solved", solution: found.first };
}
