import { expect, it } from "vitest";
import { preprocess } from "./digitsV2";
import fixtures from "./parity.json";

// PENDING G1 — run with Vitest once the app runner lands.
it.each(fixtures)("matches Python for $width × $height", ({ width, height, pixels, expected }) => {
  const actual = preprocess({ width, height, data: new Uint8ClampedArray(pixels) });
  expect(actual).toHaveLength(400);
  expect(expected).toHaveLength(400);
  actual.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(1e-7));
});
