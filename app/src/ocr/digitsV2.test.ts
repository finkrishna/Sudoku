import { expect, it } from "vitest";
import { preprocess } from "./digitsV2";
import fixtures from "./parity.json";

it.each(fixtures)("matches Python for $name $width × $height", ({ width, height, pixels, expected }) => {
  const actual = preprocess({ width, height, data: new Uint8ClampedArray(pixels) });
  expect(actual).toHaveLength(400);
  expect(expected).toHaveLength(400);
  actual.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(1e-7));
});

function tensor(name: string) {
  const { width, height, pixels } = fixtures.find(f => f.name === name)!;
  return preprocess({ width, height, data: new Uint8ClampedArray(pixels) });
}

it("centers a thin one without stretching it across the input", () => {
  const row = tensor("thin-one").slice(200, 220);
  expect(row[9]).toBeGreaterThan(0.8);
  expect(row[10]).toBeGreaterThan(0.8);
  expect(row.filter(v => v > 0.5).length).toBeLessThan(10);
});

it("retains faint pencil contrast", () => {
  const pencil = tensor("pencil");
  expect(Math.max(...pencil)).toBeGreaterThan(0.8);
  expect(Math.min(...pencil)).toBe(0);
});

it("removes the left grid line but keeps the touching top stroke", () => {
  const seven = tensor("touching");
  expect(seven[0]).toBeGreaterThan(0.8);
  expect(seven[380]).toBeLessThan(0.1);
});

it("does not magnify disconnected specks", () => {
  expect(Math.max(...tensor("specks"))).toBe(0);
});

it("rejects small candidate sevens while retaining a full-size seven", () => {
  expect(Math.max(...tensor("notes"))).toBe(0);
  expect(Math.max(...tensor("touching"))).toBeGreaterThan(0.8);
});
