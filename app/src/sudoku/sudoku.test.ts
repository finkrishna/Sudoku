/**
 * @vitest-environment node
 */
import { solve, validate } from "./index";

/**
 * Independent of the dancing-links solver. Most-constrained cell first.
 * Stops at `limit` so "at least two" can be checked without enumerating
 * every completion of an open board.
 */
function countSolutions(
  start: readonly number[],
  limit: number
): { count: number; first: number[] | null } {
  const grid = start.slice();
  const rowUsed = Array.from({ length: 9 }, () => new Set<number>());
  const colUsed = Array.from({ length: 9 }, () => new Set<number>());
  const boxUsed = Array.from({ length: 9 }, () => new Set<number>());

  for (let index = 0; index < 81; index++) {
    const digit = grid[index];
    if (digit === 0) {
      continue;
    }
    const row = Math.floor(index / 9);
    const col = index % 9;
    const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    if (
      rowUsed[row].has(digit) ||
      colUsed[col].has(digit) ||
      boxUsed[box].has(digit)
    ) {
      return { count: 0, first: null };
    }
    rowUsed[row].add(digit);
    colUsed[col].add(digit);
    boxUsed[box].add(digit);
  }

  const result: { count: number; first: number[] | null } = {
    count: 0,
    first: null,
  };

  function candidates(index: number): number[] {
    const row = Math.floor(index / 9);
    const col = index % 9;
    const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    const options: number[] = [];
    for (let digit = 1; digit <= 9; digit++) {
      if (
        !rowUsed[row].has(digit) &&
        !colUsed[col].has(digit) &&
        !boxUsed[box].has(digit)
      ) {
        options.push(digit);
      }
    }
    return options;
  }

  function search(): void {
    if (result.count >= limit) {
      return;
    }
    let bestIndex = -1;
    let best: number[] | null = null;
    for (let index = 0; index < 81; index++) {
      if (grid[index] !== 0) {
        continue;
      }
      const options = candidates(index);
      if (options.length === 0) {
        return;
      }
      if (best === null || options.length < best.length) {
        best = options;
        bestIndex = index;
      }
    }
    if (bestIndex === -1 || best === null) {
      result.count += 1;
      if (result.first === null) {
        result.first = grid.slice();
      }
      return;
    }
    const row = Math.floor(bestIndex / 9);
    const col = bestIndex % 9;
    const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    for (const digit of best) {
      if (result.count >= limit) {
        return;
      }
      grid[bestIndex] = digit;
      rowUsed[row].add(digit);
      colUsed[col].add(digit);
      boxUsed[box].add(digit);
      search();
      boxUsed[box].delete(digit);
      colUsed[col].delete(digit);
      rowUsed[row].delete(digit);
      grid[bestIndex] = 0;
    }
  }

  search();
  return result;
}

function givens(grid: readonly number[]): number {
  return grid.filter((digit) => digit !== 0).length;
}

function blank(): number[] {
  return new Array(81).fill(0);
}

function place(grid: number[], row: number, col: number, digit: number): void {
  grid[row * 9 + col] = digit;
}

/**
 * The example on the English Wikipedia "Sudoku" article.
 * Published solution is the usual one for that clue set.
 */
const WIKIPEDIA_PUZZLE = [
  5, 3, 0, 0, 7, 0, 0, 0, 0, 6, 0, 0, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6,
  0, 8, 0, 0, 0, 6, 0, 0, 0, 3, 4, 0, 0, 8, 0, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0,
  0, 6, 0, 6, 0, 0, 0, 0, 2, 8, 0, 0, 0, 0, 4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0,
  0, 7, 9,
];

const WIKIPEDIA_SOLUTION = [
  5, 3, 4, 6, 7, 8, 9, 1, 2, 6, 7, 2, 1, 9, 5, 3, 4, 8, 1, 9, 8, 3, 4, 2, 5, 6,
  7, 8, 5, 9, 7, 6, 1, 4, 2, 3, 4, 2, 6, 8, 5, 3, 7, 9, 1, 7, 1, 3, 9, 2, 4, 8,
  5, 6, 9, 6, 1, 5, 3, 7, 2, 8, 4, 2, 8, 7, 4, 1, 9, 6, 3, 5, 3, 4, 5, 2, 8, 6,
  1, 7, 9,
];

/**
 * 17-clue grid circulated from Gordon Royle's catalogue
 * (single given 1 at r1c8). 17 is the minimum for a unique 9×9 sudoku.
 */
const SEVENTEEN_CLUE = [
  0, 0, 0, 0, 0, 0, 0, 1, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 5, 0, 4, 0, 7, 0, 0, 8, 0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 9, 0, 0,
  0, 0, 3, 0, 0, 4, 0, 0, 2, 0, 0, 0, 5, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 6,
  0, 0, 0,
];

const SEVENTEEN_SOLUTION = [
  6, 9, 3, 7, 8, 4, 5, 1, 2, 4, 8, 7, 5, 1, 2, 9, 3, 6, 1, 2, 5, 9, 6, 3, 8, 7,
  4, 9, 3, 2, 6, 5, 1, 4, 8, 7, 5, 6, 8, 2, 4, 7, 3, 9, 1, 7, 4, 1, 3, 9, 8, 6,
  2, 5, 3, 1, 9, 4, 7, 5, 2, 6, 8, 8, 5, 6, 1, 2, 9, 7, 4, 3, 2, 7, 4, 8, 3, 6,
  1, 5, 9,
];

/**
 * Arto Inkala's June 2012 puzzle (21 givens), circulated as Everest.
 * Clues: 800000000003600000070090200050007000000045700000100030001000068008500010090000400
 * Published completion: 812753649943682175675491283154237896369845721287169534521974368438526917796318452
 */
const INKALA_2012 = [
  8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 6, 0, 0, 0, 0, 0, 0, 7, 0, 0, 9, 0, 2, 0,
  0, 0, 5, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0, 4, 5, 7, 0, 0, 0, 0, 0, 1, 0, 0, 0,
  3, 0, 0, 0, 1, 0, 0, 0, 0, 6, 8, 0, 0, 8, 5, 0, 0, 0, 1, 0, 0, 9, 0, 0, 0, 0, 4,
  0, 0,
];

const INKALA_2012_SOLUTION = [
  8, 1, 2, 7, 5, 3, 6, 4, 9, 9, 4, 3, 6, 8, 2, 1, 7, 5, 6, 7, 5, 4, 9, 1, 2, 8,
  3, 1, 5, 4, 2, 3, 7, 8, 9, 6, 3, 6, 9, 8, 4, 5, 7, 2, 1, 2, 8, 7, 1, 6, 9, 5,
  3, 4, 5, 2, 1, 9, 7, 4, 3, 6, 8, 4, 3, 8, 5, 2, 6, 9, 1, 7, 7, 9, 6, 3, 1, 8,
  4, 5, 2,
];

describe("validate", () => {
  it("returns no conflicts for the Wikipedia clue set", () => {
    expect(validate(WIKIPEDIA_PUZZLE)).toEqual([]);
  });

  it("names the row and both cells when a digit repeats in a row only", () => {
    const grid = blank();
    place(grid, 0, 0, 1);
    place(grid, 0, 3, 1);
    expect(validate(grid)).toEqual([
      {
        unit: "row",
        index: 0,
        digit: 1,
        cells: [
          { row: 0, col: 0 },
          { row: 0, col: 3 },
        ],
      },
    ]);
  });

  it("names the column when a digit repeats in a column only", () => {
    const grid = blank();
    place(grid, 0, 0, 4);
    place(grid, 3, 0, 4);
    expect(validate(grid)).toEqual([
      {
        unit: "column",
        index: 0,
        digit: 4,
        cells: [
          { row: 0, col: 0 },
          { row: 3, col: 0 },
        ],
      },
    ]);
  });

  it("names the box when a digit repeats in a box only", () => {
    const grid = blank();
    place(grid, 0, 0, 1);
    place(grid, 1, 2, 1);
    expect(validate(grid)).toEqual([
      {
        unit: "box",
        index: 0,
        digit: 1,
        cells: [
          { row: 0, col: 0 },
          { row: 1, col: 2 },
        ],
      },
    ]);
  });

  it("lists every involved cell when the same digit is in three places", () => {
    const grid = blank();
    place(grid, 4, 1, 8);
    place(grid, 4, 4, 8);
    place(grid, 4, 8, 8);
    const conflicts = validate(grid);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].cells).toEqual([
      { row: 4, col: 1 },
      { row: 4, col: 4 },
      { row: 4, col: 8 },
    ]);
  });

  it("rejects a grid that is not 81 integers in 0..9", () => {
    expect(() => validate(WIKIPEDIA_PUZZLE.slice(0, 80))).toThrow(/81 integers/);
  });
});

describe("solve", () => {
  it("solves the Wikipedia puzzle to the published solution", () => {
    const oracle = countSolutions(WIKIPEDIA_PUZZLE, 2);
    expect(oracle).toEqual({ count: 1, first: WIKIPEDIA_SOLUTION });
    const result = solve(WIKIPEDIA_PUZZLE);
    expect(result).toEqual({ status: "solved", solution: WIKIPEDIA_SOLUTION });
  });

  it("solves a 17-clue puzzle to its single published solution", () => {
    expect(givens(SEVENTEEN_CLUE)).toBe(17);
    const oracle = countSolutions(SEVENTEEN_CLUE, 2);
    expect(oracle).toEqual({ count: 1, first: SEVENTEEN_SOLUTION });
    expect(solve(SEVENTEEN_CLUE)).toEqual({
      status: "solved",
      solution: SEVENTEEN_SOLUTION,
    });
  });

  it("solves Inkala's 2012 hard puzzle to its published solution", () => {
    expect(givens(INKALA_2012)).toBe(21);
    const oracle = countSolutions(INKALA_2012, 2);
    expect(oracle).toEqual({ count: 1, first: INKALA_2012_SOLUTION });
    expect(solve(INKALA_2012)).toEqual({
      status: "solved",
      solution: INKALA_2012_SOLUTION,
    });
  });

  it("returns invalid_input for a board that already has a conflict, and no solution", () => {
    const grid = WIKIPEDIA_PUZZLE.slice();
    // r1c1 is 5 and r1c3 is blank. 5 is already in that row.
    place(grid, 0, 2, 5);
    expect(validate(grid).length).toBeGreaterThan(0);
    expect(solve(grid)).toEqual({ status: "invalid_input" });
  });

  it("returns no_solution when the clues do not repeat but nothing completes them", () => {
    const grid = WIKIPEDIA_PUZZLE.slice();
    // The published digit at r1c3 is 4. 2 is not already in that row, column, or box.
    place(grid, 0, 2, 2);
    expect(validate(grid)).toEqual([]);
    expect(countSolutions(grid, 1)).toEqual({ count: 0, first: null });
    expect(solve(grid)).toEqual({ status: "no_solution" });
  });

  it("returns multiple_solutions and no grid for an empty board", () => {
    const grid = blank();
    expect(countSolutions(grid, 2).count).toBe(2);
    expect(solve(grid)).toEqual({ status: "multiple_solutions" });
  });

  it("returns multiple_solutions for a completed grid with a four-cell swap left blank", () => {
    // Wikipedia solution, rows 1 and 4, columns 4 and 5:
    //   6 7
    //   7 6
    // Clearing that rectangle leaves exactly the original filling and the swap.
    const grid = WIKIPEDIA_SOLUTION.slice();
    place(grid, 0, 3, 0);
    place(grid, 0, 4, 0);
    place(grid, 3, 3, 0);
    place(grid, 3, 4, 0);
    expect(validate(grid)).toEqual([]);
    expect(countSolutions(grid, 3).count).toBe(2);
    expect(solve(grid)).toEqual({ status: "multiple_solutions" });
  });

  it("accepts a fully solved valid grid as already solved", () => {
    expect(validate(WIKIPEDIA_SOLUTION)).toEqual([]);
    expect(solve(WIKIPEDIA_SOLUTION)).toEqual({
      status: "solved",
      solution: WIKIPEDIA_SOLUTION,
    });
  });

  it("returns invalid_input for a short grid, a digit above 9, and a non-integer", () => {
    expect(solve(WIKIPEDIA_PUZZLE.slice(0, 80))).toEqual({
      status: "invalid_input",
    });
    const tooHigh = WIKIPEDIA_PUZZLE.slice();
    tooHigh[2] = 10;
    expect(solve(tooHigh)).toEqual({ status: "invalid_input" });
    const fraction = WIKIPEDIA_PUZZLE.slice();
    fraction[2] = 1.5;
    expect(solve(fraction)).toEqual({ status: "invalid_input" });
  });

  it("measures solve() on the Inkala puzzle", () => {
    const samples: number[] = [];
    for (let run = 0; run < 21; run++) {
      const start = performance.now();
      const result = solve(INKALA_2012);
      samples.push(performance.now() - start);
      expect(result.status).toBe("solved");
    }
    const sorted = samples.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    console.log(
      JSON.stringify({
        puzzle: "Inkala 2012",
        clock: "performance.now",
        includes: "new SudokuSolver() matrix build plus search stopped at 2",
        runs: samples.length,
        samplesMs: samples,
        minMs: sorted[0],
        medianMs: median,
        maxMs: sorted[sorted.length - 1],
      })
    );
  });
});
