import Image from "../augmentedReality/imageProcessing/Image";

/**
 * Cuts a rectified grid into 81 crops.
 *
 * The homography puts the four outer corners on the square's corners. A bowed
 * page or a lens still leaves the internal lines off an even 1/9 split. This
 * finds the 10 horizontal and 10 vertical lines, allows each a gentle curve,
 * and resamples the area between neighbouring lines into a square crop.
 *
 * The crop side stays CELL_CROP_SIZE. That is the square size the still-image
 * path already hands to the recognizer.
 *
 * When the lines are not confident, or they already sit on the 1/9 grid, the
 * cuts are the uniform split. The constants below were picked on the Lexski
 * val split. They are not learned.
 */

/** Square crop handed to the recognizer. PROCESSING_SIZE / 9. */
export const CELL_CROP_SIZE = 100;

/**
 * How far an inner line may sit from its 1/9 position, as a fraction of a cell.
 * The window stops short of the cell centre, where a digit stroke lives.
 * Picked on val. Lines 0 and 9 use CELL_LINE_OUTER_SEARCH_FRACTION.
 */
export const CELL_LINE_SEARCH_FRACTION = 0.42;

/**
 * How far line 0 and line 9 may sit from their 1/9 position, inward and
 * outward, as a fraction of a cell. Wider than the inner window so an inset
 * outer rule is still found. 0.75 stops a quarter of a cell short of the next
 * ideal line. Picked from the G10 val diagnosis: past about 4% margin the
 * outer rule leaves the 0.42 window.
 */
export const CELL_LINE_OUTER_SEARCH_FRACTION = 0.75;

/**
 * A strip votes for a line only when its ridge is at least this many grey
 * levels above the paper beside it. Picked on val.
 */
export const CELL_LINE_MIN_CONTRAST = 12;

/**
 * Fraction of strips that must agree before a line is kept. Picked on val.
 */
export const CELL_LINE_MIN_SUPPORT = 0.6;

/**
 * How many of the 20 lines must clear the support check. Below this, every
 * cell uses the uniform 1/9 split. Picked on val.
 */
export const CELL_LINE_MIN_COUNT = 16;

/**
 * Each axis must keep at least this many of its 10 lines. Picked on val.
 */
export const CELL_LINE_MIN_PER_AXIS = 7;

/**
 * Largest bow of one line, as a fraction of a cell. A larger bend is not the
 * gentle curve this fitter is for, so that line is dropped. Picked on val.
 */
export const CELL_LINE_MAX_BEND_CELLS = 0.55;

/**
 * RMS of the strip votes against the fitted curve, as a fraction of a cell.
 * Picked on val.
 */
export const CELL_LINE_MAX_RMS_CELLS = 0.08;

/**
 * Neighbouring lines closer than this, as a fraction of a cell, are rejected
 * and the board falls back to the uniform split. Picked on val.
 */
export const CELL_LINE_MIN_GAP_CELLS = 0.55;

/**
 * When every fitted boundary is within this many pixels of the 1/9 line, the
 * uniform split is used so a thickness of ink does not move an already even
 * grid. Picked on val.
 */
export const CELL_LINE_UNIFORM_SNAP_PX = 8;

/**
 * Fitted lines replace the 1/9 split only when their ridge score is at least
 * this much higher, summed over strips. Picked on val. Zero means a fit that
 * sits on fainter ink than the even grid is rejected.
 */
export const CELL_LINE_MIN_SCORE_GAIN = 0;

/**
 * How many of the 10 lines must sit on one spacing model. A line farther than
 * CELL_LINE_ROBUST_RESIDUAL_CELLS is pulled back onto that model. Fewer
 * inliers and the whole axis stays on the 1/9 split. Picked on val.
 */
export const CELL_LINE_ROBUST_INLIERS = 7;

/** Residual, as a fraction of a cell, beyond which a line is treated as a jump. Picked on val. */
export const CELL_LINE_ROBUST_RESIDUAL_CELLS = 0.12;

/** Fitted spacing, as a multiple of one cell. Outside this, the axis is rejected. Picked on val. */
export const CELL_LINE_SPACING_MIN = 0.8;
export const CELL_LINE_SPACING_MAX = 1.2;

/**
 * How far either end of a line may sit from its own midpoint, as a fraction of
 * a cell. Matches CELL_LINE_MAX_BEND_CELLS. A larger tilt or hook keeps the
 * 1/9 split. Raised from 0.35: on the G10 val jitter, 41 of 48 bow rejects
 * were at or under 0.55, and the extra tilt came from ±2% corner jitter.
 */
export const CELL_LINE_MAX_END_BOW_CELLS = 0.55;

/**
 * An end this many pixels outside the square is pulled back onto the boundary
 * when the axis spacing is inside CELL_LINE_SPACING_MIN..CELL_LINE_SPACING_MAX.
 * Farther out, the axis is rejected. 18px is 2% of the 900px square, the same
 * corner jitter as that recipe. On val, the 13 repaired axes that cleared a
 * 0.55-cell bow and failed the old ±4px clamp overhung by 5–17px.
 */
export const CELL_LINE_END_CLIP_PX = 18;

const STRIPS = 15;

interface Quad {
  a: number;
  b: number;
  c: number;
}

export interface CellCutPlan {
  mode: "lines" | "uniform";
  /** Ten boundary positions at the board centre. Empty when mode is uniform. */
  horizontalCenter: number[];
  verticalCenter: number[];
  /** Largest distance from a fitted boundary to the 1/9 line, in pixels. 0 when uniform. */
  maxDev: number;
  /** Ridge strength on the fitted lines and on the even 1/9 lines. 0 when uniform. */
  fittedScore: number;
  uniformScore: number;
}

let lastCut: CellCutPlan = {
  mode: "uniform",
  horizontalCenter: [],
  verticalCenter: [],
  maxDev: 0,
  fittedScore: 0,
  uniformScore: 0,
};

/** Last cut decision. The real-image harness reads this; the app path does not. */
export function takeLastCellCut(): CellCutPlan {
  return lastCut;
}

export function planCellCuts(square: Image): CellCutPlan {
  return fitGrid(square).plan;
}

export function cropsFromAlignedGrid(square: Image): ImageData[] {
  const fitted = fitGrid(square);
  if (fitted.plan.mode === "uniform") return uniformCrops(square);
  return curvedCrops(square, fitted.horizontal, fitted.vertical);
}

function uniformCrops(square: Image): ImageData[] {
  const cell = square.width / 9;
  const crops: ImageData[] = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const sub = square.subImage(col * cell, row * cell, (col + 1) * cell, (row + 1) * cell);
      crops.push(sub.toImageData());
    }
  }
  return crops;
}

interface FittedGrid {
  horizontal: Quad[];
  vertical: Quad[];
  strength: number;
  fittedScore: number;
  uniformScore: number;
  plan: CellCutPlan;
}

function fitGrid(square: Image): FittedGrid {
  const uniform: FittedGrid = {
    horizontal: [],
    vertical: [],
    strength: -1,
    fittedScore: 0,
    uniformScore: 0,
    plan: {
      mode: "uniform",
      horizontalCenter: [],
      verticalCenter: [],
      maxDev: 0,
      fittedScore: 0,
      uniformScore: 0,
    },
  };
  const { width, height } = square;
  if (width !== height || width % 9 !== 0 || width < 9) {
    lastCut = uniform.plan;
    return uniform;
  }
  const dark = axisLines(square, "dark");
  const light = axisLines(square, "light");
  const chosen = (dark?.strength ?? -1) >= (light?.strength ?? -1) ? dark : light;
  if (!chosen) {
    lastCut = uniform.plan;
    return uniform;
  }
  let horizontal = chooseAxis(chosen.horizontal, width);
  let vertical = chooseAxis(chosen.vertical, width);
  if (linesCross(horizontal, width)) horizontal = uniformLines(width);
  if (linesCross(vertical, width)) vertical = uniformLines(width);
  const dev = Math.max(lineDeviation(horizontal, width), lineDeviation(vertical, width));
  const fittedScore = (chosen.horizontal?.fittedScore ?? 0) + (chosen.vertical?.fittedScore ?? 0);
  const uniformScore = (chosen.horizontal?.uniformScore ?? 0) + (chosen.vertical?.uniformScore ?? 0);
  const even = uniformLines(width);
  // One direction on its own was, on val, a false ridge: it raised photo cell
  // errors. A bowed page or an inset grid moves both axes, so both must clear.
  if (sameLines(horizontal, even) || sameLines(vertical, even)) {
    lastCut = { ...uniform.plan, maxDev: dev, fittedScore, uniformScore };
    return uniform;
  }
  const mid = (width - 1) / 2;
  const plan: CellCutPlan = {
    mode: "lines",
    horizontalCenter: horizontal.map((line) => evalQuad(line, mid)),
    verticalCenter: vertical.map((line) => evalQuad(line, mid)),
    maxDev: dev,
    fittedScore,
    uniformScore,
  };
  lastCut = plan;
  return { horizontal, vertical, strength: chosen.strength, fittedScore, uniformScore, plan };
}

function sameLines(left: Quad[], right: Quad[]): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) {
    if (left[i].a !== right[i].a || left[i].b !== right[i].b || left[i].c !== right[i].c) return false;
  }
  return true;
}

function uniformLines(size: number): Quad[] {
  const cell = size / 9;
  return Array.from({ length: 10 }, (_, index) => ({ a: index * cell, b: 0, c: 0 }));
}

function chooseAxis(fit: AxisFit | null, size: number): Quad[] {
  if (!fit || fit.fittedScore < fit.uniformScore + CELL_LINE_MIN_SCORE_GAIN) return uniformLines(size);
  const repaired = repairAxis(fit.lines, size);
  // repairAxis already rejected a spacing outside 0.8–1.2. Only those axes
  // have an end clipped back onto the square.
  if (!repaired) return uniformLines(size);
  const clipped = clipAxisEnds(repaired, size);
  if (!gentleAxis(clipped, size)) return uniformLines(size);
  if (lineDeviation(clipped, size) <= CELL_LINE_UNIFORM_SNAP_PX) return uniformLines(size);
  return clipped;
}

function gentleAxis(lines: Quad[], size: number): boolean {
  const cell = size / 9;
  const mid = (size - 1) / 2;
  const bow = cell * CELL_LINE_MAX_END_BOW_CELLS;
  for (const line of lines) {
    const y0 = evalQuad(line, 0);
    const y1 = evalQuad(line, mid);
    const y2 = evalQuad(line, size - 1);
    if (y1 < 0 || y1 > size) return false;
    if (y0 < 0 || y2 < 0 || y0 > size || y2 > size) return false;
    if (Math.abs(y0 - y1) > bow || Math.abs(y2 - y1) > bow) return false;
  }
  return true;
}

/** Move an end that sits just outside the square onto the boundary. The midpoint stays put. */
function clipAxisEnds(lines: Quad[], size: number): Quad[] {
  const mid = (size - 1) / 2;
  const far = size - 1;
  return lines.map((line) => clipEnd(clipEnd(line, 0, far, mid, size), far, 0, mid, size));
}

function clipEnd(line: Quad, xEnd: number, xOther: number, mid: number, size: number): Quad {
  const y = evalQuad(line, xEnd);
  let target = y;
  if (y < 0 && y >= -CELL_LINE_END_CLIP_PX) target = 0;
  else if (y > size && y <= size + CELL_LINE_END_CLIP_PX) target = size;
  if (target === y) return line;
  return quadThrough(xEnd, target, mid, evalQuad(line, mid), xOther, evalQuad(line, xOther));
}

function quadThrough(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): Quad {
  const d01 = (y1 - y0) / (x1 - x0);
  const d12 = (y2 - y1) / (x2 - x1);
  const c = (d12 - d01) / (x2 - x0);
  const b = d01 - c * (x0 + x1);
  const a = y0 - b * x0 - c * x0 * x0;
  return { a, b, c };
}

/**
 * Keep a gently shifted or bowed axis. A line that jumps off the spacing
 * model is replaced by that model. Returns null when no single spacing fits.
 */
function repairAxis(lines: Quad[], size: number): Quad[] | null {
  const cell = size / 9;
  const mid = (size - 1) / 2;
  const centers = lines.map((line) => evalQuad(line, mid));
  let active = centers.map((_, index) => index);
  let offset = 0;
  let spacing = cell;
  const cut = cell * CELL_LINE_ROBUST_RESIDUAL_CELLS;
  for (let iter = 0; iter < 4; iter++) {
    if (active.length < CELL_LINE_ROBUST_INLIERS) return null;
    let sumI = 0;
    let sumII = 0;
    let sumY = 0;
    let sumIY = 0;
    for (const index of active) {
      sumI += index;
      sumII += index * index;
      sumY += centers[index];
      sumIY += index * centers[index];
    }
    const n = active.length;
    const det = n * sumII - sumI * sumI;
    if (Math.abs(det) < 1e-6) return null;
    offset = (sumY * sumII - sumI * sumIY) / det;
    spacing = (n * sumIY - sumI * sumY) / det;
    const next = active.filter((index) => Math.abs(centers[index] - (offset + index * spacing)) <= cut);
    if (next.length === active.length) break;
    active = next;
  }
  if (active.length < CELL_LINE_ROBUST_INLIERS) return null;
  if (spacing < cell * CELL_LINE_SPACING_MIN || spacing > cell * CELL_LINE_SPACING_MAX) return null;
  const inlier = new Set(active);
  return lines.map((line, index) => (inlier.has(index) ? line : { a: offset + index * spacing, b: 0, c: 0 }));
}

function lineDeviation(lines: Quad[], size: number): number {
  const cell = size / 9;
  let maxDev = 0;
  for (let i = 0; i < lines.length; i++) {
    const ideal = i * cell;
    for (const x of [0, (size - 1) / 2, size - 1]) {
      maxDev = Math.max(maxDev, Math.abs(evalQuad(lines[i], x) - ideal));
    }
  }
  return maxDev;
}

interface AxisPair {
  horizontal: AxisFit | null;
  vertical: AxisFit | null;
  strength: number;
}

function axisLines(square: Image, polarity: "dark" | "light"): AxisPair | null {
  const horizontal = fitAxis(square, "horizontal", polarity);
  const vertical = fitAxis(square, "vertical", polarity);
  const horizontalOk = !!horizontal && horizontal.kept >= CELL_LINE_MIN_PER_AXIS;
  const verticalOk = !!vertical && vertical.kept >= CELL_LINE_MIN_PER_AXIS;
  if (!horizontalOk && !verticalOk) return null;
  const kept = (horizontalOk ? horizontal!.kept : 0) + (verticalOk ? vertical!.kept : 0);
  if (horizontalOk && verticalOk && kept < CELL_LINE_MIN_COUNT) {
    // Keep the stronger direction when the pair does not clear the board threshold.
    if ((horizontal?.strength ?? 0) >= (vertical?.strength ?? 0)) {
      return { horizontal, vertical: null, strength: horizontal?.strength ?? 0 };
    }
    return { horizontal: null, vertical, strength: vertical?.strength ?? 0 };
  }
  return {
    horizontal: horizontalOk ? horizontal : null,
    vertical: verticalOk ? vertical : null,
    strength: (horizontalOk ? horizontal!.strength : 0) + (verticalOk ? vertical!.strength : 0),
  };
}

interface AxisFit {
  lines: Quad[];
  kept: number;
  strength: number;
  fittedScore: number;
  uniformScore: number;
}

function fitAxis(square: Image, axis: "horizontal" | "vertical", polarity: "dark" | "light"): AxisFit | null {
  const size = square.width;
  const cell = size / 9;
  const profiles = stripProfiles(square, axis, polarity);
  const innerSearch = cell * CELL_LINE_SEARCH_FRACTION;
  const outerSearch = cell * CELL_LINE_OUTER_SEARCH_FRACTION;
  const accepted: Array<Quad | null> = [];
  let kept = 0;
  let strength = 0;
  for (let i = 0; i < 10; i++) {
    const ideal = i * cell;
    const search = i === 0 || i === 9 ? outerSearch : innerSearch;
    const xs: number[] = [];
    const ys: number[] = [];
    let lineStrength = 0;
    for (let s = 0; s < STRIPS; s++) {
      const x0 = Math.floor((s * size) / STRIPS);
      const x1 = Math.max(x0 + 1, Math.floor(((s + 1) * size) / STRIPS));
      const peak = peakIn(profiles[s], ideal - search, ideal + search);
      if (!peak || peak.score < CELL_LINE_MIN_CONTRAST) continue;
      xs.push((x0 + x1 - 1) / 2);
      ys.push(peak.y);
      lineStrength += peak.score;
    }
    const quad = fitVotes(xs, ys, size, cell);
    accepted.push(quad);
    if (quad) {
      kept++;
      strength += lineStrength;
    }
  }
  const lines = fillMissing(accepted, size);
  if (!lines) return null;
  let fittedScore = 0;
  let uniformScore = 0;
  for (let i = 0; i < 10; i++) {
    const ideal = i * cell;
    for (let s = 0; s < STRIPS; s++) {
      const x0 = Math.floor((s * size) / STRIPS);
      const x1 = Math.max(x0 + 1, Math.floor(((s + 1) * size) / STRIPS));
      const x = (x0 + x1 - 1) / 2;
      fittedScore += ridgeAt(profiles[s], evalQuad(lines[i], x));
      uniformScore += ridgeAt(profiles[s], ideal);
    }
  }
  return { lines, kept, strength, fittedScore, uniformScore };
}

function ridgeAt(contrast: Float32Array, y: number): number {
  const i = Math.round(y);
  if (i < 0 || i >= contrast.length) return 0;
  return Math.max(0, contrast[i]);
}

/** Ridge height along one axis, one profile per strip. */
function stripProfiles(square: Image, axis: "horizontal" | "vertical", polarity: "dark" | "light"): Float32Array[] {
  const size = square.width;
  const bytes = square.bytes;
  const cell = size / 9;
  const near = Math.max(3, Math.round(cell * 0.06));
  const far = Math.max(near + 2, Math.round(cell * 0.16));
  const raw = Array.from({ length: STRIPS }, () => new Float32Array(size));
  for (let along = 0; along < size; along++) {
    const strip = Math.min(STRIPS - 1, Math.floor((along * STRIPS) / size));
    const profile = raw[strip];
    for (let cross = 0; cross < size; cross++) {
      const center = pixel(bytes, size, axis, along, cross);
      const darker = Math.max(
        ridge(bytes, size, axis, along, cross, center, near, polarity),
        ridge(bytes, size, axis, along, cross, center, far, polarity)
      );
      if (darker > 0) profile[cross] += darker;
    }
  }
  return raw.map((profile, strip) => {
    const smooth = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const left = profile[i === 0 ? 0 : i - 1];
      const right = profile[i === size - 1 ? i : i + 1];
      smooth[i] = (left + profile[i] * 2 + right) / 4;
    }
    const width = stripWidth(size, strip);
    const out = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const center = smooth[i] / width;
      const sides = (smooth[Math.max(0, i - far)] + smooth[Math.min(size - 1, i + far)]) / 2 / width;
      out[i] = center - sides;
    }
    return out;
  });
}

function stripWidth(size: number, strip: number): number {
  const start = Math.floor((strip * size) / STRIPS);
  const end = Math.floor(((strip + 1) * size) / STRIPS);
  return Math.max(1, end - start);
}

function ridge(
  bytes: Uint8ClampedArray,
  size: number,
  axis: "horizontal" | "vertical",
  along: number,
  cross: number,
  center: number,
  radius: number,
  polarity: "dark" | "light"
): number {
  const left = cross - radius;
  const right = cross + radius;
  const hasLeft = left >= 0;
  const hasRight = right < size;
  if (!hasLeft && !hasRight) return 0;
  const paper =
    hasLeft && hasRight
      ? (pixel(bytes, size, axis, along, left) + pixel(bytes, size, axis, along, right)) / 2
      : pixel(bytes, size, axis, along, hasLeft ? left : right);
  return polarity === "dark" ? paper - center : center - paper;
}

function pixel(
  bytes: Uint8ClampedArray,
  size: number,
  axis: "horizontal" | "vertical",
  along: number,
  cross: number
): number {
  if (axis === "horizontal") return bytes[cross * size + along];
  return bytes[along * size + cross];
}

function peakIn(contrast: Float32Array, lo: number, hi: number): { y: number; score: number } | null {
  const size = contrast.length;
  const start = Math.max(1, Math.ceil(lo));
  const end = Math.min(size - 2, Math.floor(hi));
  if (end < start) return null;
  let best = 0;
  let bestAt = start;
  for (let y = start; y <= end; y++) {
    if (contrast[y] > best) {
      best = contrast[y];
      bestAt = y;
    }
  }
  if (!(best > 0)) return null;
  const floor = best * 0.75;
  let left = bestAt;
  let right = bestAt;
  while (left > start && contrast[left - 1] >= floor) left--;
  while (right < end && contrast[right + 1] >= floor) right++;
  // Pixel `left` covers [left, left+1). The plateau centre is the line centre.
  return { y: (left + right + 1) / 2, score: best };
}

function fitVotes(xs: number[], ys: number[], size: number, cell: number): Quad | null {
  if (xs.length < Math.ceil(STRIPS * CELL_LINE_MIN_SUPPORT)) return null;
  let fit = leastSquares(xs, ys);
  if (!fit) return null;
  const keptX: number[] = [];
  const keptY: number[] = [];
  const residuals = xs.map((x, i) => Math.abs(ys[i] - evalQuad(fit as Quad, x)));
  const ordered = residuals.slice().sort((a, b) => a - b);
  const median = ordered[Math.floor(ordered.length / 2)];
  const cut = Math.max(median * 2.5, cell * 0.05);
  for (let i = 0; i < xs.length; i++) {
    if (residuals[i] <= cut) {
      keptX.push(xs[i]);
      keptY.push(ys[i]);
    }
  }
  if (keptX.length < Math.ceil(STRIPS * CELL_LINE_MIN_SUPPORT)) return null;
  if (keptX.length !== xs.length) {
    const refit = leastSquares(keptX, keptY);
    if (!refit) return null;
    fit = refit;
  }
  const bend = Math.abs(fit.c) * ((size - 1) / 2) ** 2;
  if (bend > cell * CELL_LINE_MAX_BEND_CELLS) return null;
  let error = 0;
  for (let i = 0; i < keptX.length; i++) {
    const delta = keptY[i] - evalQuad(fit, keptX[i]);
    error += delta * delta;
  }
  const rms = Math.sqrt(error / keptX.length);
  if (rms > cell * CELL_LINE_MAX_RMS_CELLS) return null;
  return fit;
}

function leastSquares(xs: number[], ys: number[]): Quad | null {
  const n = xs.length;
  if (n < 4) return null;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  let t0 = 0;
  let t1 = 0;
  let t2 = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    const x2 = x * x;
    s1 += x;
    s2 += x2;
    s3 += x2 * x;
    s4 += x2 * x2;
    t0 += y;
    t1 += x * y;
    t2 += x2 * y;
  }
  const s0 = n;
  const det = det3(s0, s1, s2, s1, s2, s3, s2, s3, s4);
  if (Math.abs(det) < 1e-6) return null;
  const a = det3(t0, s1, s2, t1, s2, s3, t2, s3, s4) / det;
  const b = det3(s0, t0, s2, s1, t1, s3, s2, t2, s4) / det;
  const c = det3(s0, s1, t0, s1, s2, t1, s2, s3, t2) / det;
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return null;
  return { a, b, c };
}

function det3(
  a00: number,
  a01: number,
  a02: number,
  a10: number,
  a11: number,
  a12: number,
  a20: number,
  a21: number,
  a22: number
): number {
  return (
    a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20)
  );
}

function fillMissing(accepted: Array<Quad | null>, size: number): Quad[] | null {
  const known = accepted
    .map((line, index) => (line ? index : -1))
    .filter((index) => index >= 0);
  if (known.length < 2) return null;
  const lines: Quad[] = [];
  for (let i = 0; i < 10; i++) {
    if (accepted[i]) {
      lines.push(accepted[i] as Quad);
      continue;
    }
    let left = -1;
    let right = -1;
    for (const index of known) {
      if (index < i) left = index;
      if (index > i && right < 0) right = index;
    }
    let line: Quad;
    if (left >= 0 && right >= 0) {
      const t = (i - left) / (right - left);
      line = lerpQuad(accepted[left] as Quad, accepted[right] as Quad, t);
    } else if (right >= 0) {
      const next = known[known.indexOf(right) + 1];
      if (next === undefined) return null;
      const t = (i - right) / (next - right);
      line = lerpQuad(accepted[right] as Quad, accepted[next] as Quad, t);
    } else {
      const prev = known[known.indexOf(left) - 1];
      if (prev === undefined) return null;
      const t = (i - prev) / (left - prev);
      line = lerpQuad(accepted[prev] as Quad, accepted[left] as Quad, t);
    }
    const mid = evalQuad(line, (size - 1) / 2);
    if (mid < -size * 0.05 || mid > size * 1.05) return null;
    lines.push(line);
  }
  return lines;
}

function lerpQuad(left: Quad, right: Quad, t: number): Quad {
  return {
    a: left.a + (right.a - left.a) * t,
    b: left.b + (right.b - left.b) * t,
    c: left.c + (right.c - left.c) * t,
  };
}

function linesCross(lines: Quad[], size: number): boolean {
  const minGap = (size / 9) * CELL_LINE_MIN_GAP_CELLS;
  for (let x = 0; x < size; x += 8) {
    let previous = evalQuad(lines[0], x);
    for (let i = 1; i < lines.length; i++) {
      const y = evalQuad(lines[i], x);
      if (y < previous + minGap) return true;
      previous = y;
    }
  }
  return false;
}

function evalQuad(quad: Quad, x: number): number {
  return quad.a + quad.b * x + quad.c * x * x;
}

function curvedCrops(square: Image, horizontal: Quad[], vertical: Quad[]): ImageData[] {
  const size = square.width;
  const bytes = square.bytes;
  const crops: ImageData[] = [];
  const out = CELL_CROP_SIZE;
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      // (width, height) matches Image.toImageData and the eval harness stub.
      // The (data, width, height) form is not what that stub accepts.
      const imageData = new ImageData(out, out);
      const data = imageData.data;
      for (let oy = 0; oy < out; oy++) {
        const v = (oy + 0.5) / out;
        for (let ox = 0; ox < out; ox++) {
          const u = (ox + 0.5) / out;
          const point = sourcePoint(horizontal, vertical, row, col, u, v, size);
          const value = Math.round(bilinear(bytes, size, point.x, point.y));
          const index = (oy * out + ox) * 4;
          data[index] = value;
          data[index + 1] = value;
          data[index + 2] = value;
          data[index + 3] = 255;
        }
      }
      crops.push(imageData);
    }
  }
  return crops;
}

function sourcePoint(
  horizontal: Quad[],
  vertical: Quad[],
  row: number,
  col: number,
  u: number,
  v: number,
  size: number
): { x: number; y: number } {
  const mid = (size - 1) / 2;
  let x = evalQuad(vertical[col], mid) + u * (evalQuad(vertical[col + 1], mid) - evalQuad(vertical[col], mid));
  let y = evalQuad(horizontal[row], mid) + v * (evalQuad(horizontal[row + 1], mid) - evalQuad(horizontal[row], mid));
  for (let iter = 0; iter < 3; iter++) {
    const yTop = evalQuad(horizontal[row], clamp(x, 0, size - 1));
    const yBot = evalQuad(horizontal[row + 1], clamp(x, 0, size - 1));
    y = yTop + (yBot - yTop) * v;
    const xLeft = evalQuad(vertical[col], clamp(y, 0, size - 1));
    const xRight = evalQuad(vertical[col + 1], clamp(y, 0, size - 1));
    x = xLeft + (xRight - xLeft) * u;
  }
  return { x, y };
}

function clamp(value: number, lo: number, hi: number): number {
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}

function bilinear(bytes: Uint8ClampedArray, size: number, x: number, y: number): number {
  const max = size - 1;
  const cx = clamp(x, 0, max);
  const cy = clamp(y, 0, max);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = x0 < max ? x0 + 1 : x0;
  const y1 = y0 < max ? y0 + 1 : y0;
  const tx = cx - x0;
  const ty = cy - y0;
  const v00 = bytes[y0 * size + x0];
  const v10 = bytes[y0 * size + x1];
  const v01 = bytes[y1 * size + x0];
  const v11 = bytes[y1 * size + x1];
  return v00 * (1 - tx) * (1 - ty) + v10 * tx * (1 - ty) + v01 * (1 - tx) * ty + v11 * tx * ty;
}
