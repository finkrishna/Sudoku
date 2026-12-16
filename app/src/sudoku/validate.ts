import type { CellRef, Conflict, Unit } from "./types";

const GRID_LENGTH = 81;

/** 81 integers in 0..9, row-major, 0 = blank. */
export function isWellFormedGrid(grid: readonly number[]): boolean {
  if (!Array.isArray(grid) || grid.length !== GRID_LENGTH) {
    return false;
  }
  for (let i = 0; i < grid.length; i++) {
    const value = grid[i];
    if (!Number.isInteger(value) || value < 0 || value > 9) {
      return false;
    }
  }
  return true;
}

function cellsFor(unit: Unit, index: number): CellRef[] {
  const cells: CellRef[] = [];
  if (unit === "row") {
    for (let col = 0; col < 9; col++) {
      cells.push({ row: index, col });
    }
  } else if (unit === "column") {
    for (let row = 0; row < 9; row++) {
      cells.push({ row, col: index });
    }
  } else {
    const boxRow = Math.floor(index / 3) * 3;
    const boxCol = (index % 3) * 3;
    for (let row = boxRow; row < boxRow + 3; row++) {
      for (let col = boxCol; col < boxCol + 3; col++) {
        cells.push({ row, col });
      }
    }
  }
  return cells;
}

function conflictsInUnit(
  grid: readonly number[],
  unit: Unit,
  index: number
): Conflict[] {
  const byDigit = new Map<number, CellRef[]>();
  for (const cell of cellsFor(unit, index)) {
    const digit = grid[cell.row * 9 + cell.col];
    if (digit === 0) {
      continue;
    }
    const existing = byDigit.get(digit);
    if (existing) {
      existing.push(cell);
    } else {
      byDigit.set(digit, [cell]);
    }
  }
  const conflicts: Conflict[] = [];
  const digits = Array.from(byDigit.keys()).sort((a, b) => a - b);
  for (const digit of digits) {
    const cells = byDigit.get(digit);
    if (cells && cells.length >= 2) {
      conflicts.push({ unit, index, digit, cells });
    }
  }
  return conflicts;
}

/**
 * Direct conflicts: the same digit twice or more in a row, column, or box.
 * Throws if `grid` is not 81 integers in 0..9. `solve` maps that case to
 * `invalid_input` instead of throwing.
 */
export function validate(grid: readonly number[]): Conflict[] {
  if (!isWellFormedGrid(grid)) {
    throw new Error(
      "validate() expects 81 integers in 0..9, row-major, with 0 meaning blank"
    );
  }
  const conflicts: Conflict[] = [];
  for (let index = 0; index < 9; index++) {
    conflicts.push(...conflictsInUnit(grid, "row", index));
  }
  for (let index = 0; index < 9; index++) {
    conflicts.push(...conflictsInUnit(grid, "column", index));
  }
  for (let index = 0; index < 9; index++) {
    conflicts.push(...conflictsInUnit(grid, "box", index));
  }
  return conflicts;
}
