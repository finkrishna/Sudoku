import adaptiveThreshold from "../augmentedReality/imageProcessing/adaptiveThreshold";
import findHomographicTransform from "../augmentedReality/imageProcessing/findHomographicTransform";
import type { CornerPoints } from "../augmentedReality/imageProcessing/getCornerPoints";
import type { Point } from "../augmentedReality/imageProcessing/getLargestConnectedComponent";
import Image from "../augmentedReality/imageProcessing/Image";

/**
 * Still-image grid finder.
 *
 * The camera path thresholds a frame with a 20px blur. Phone photos are much
 * larger than those frames, so detection shrinks to DETECTION_MAX_SIDE first.
 * 720 was picked because it sits in the same size range as those camera frames,
 * which keeps THRESHOLD and BLUR meaningful. The shrink is nearest-neighbour:
 * averaging erases one-pixel screenshot lines.
 *
 * A puzzle may touch every edge of the photo. The old finder rejected any
 * component bigger than 90% of the short side.
 *
 * Line-coverage numbers below were picked while developing on the train and
 * val splits. They are not learned thresholds.
 */

/** Long side of the image that adaptive threshold runs on. */
export const DETECTION_MAX_SIDE = 720;

/** Same adaptive-threshold settings as the camera path. */
export const DETECT_THRESHOLD = 20;
export const DETECT_BLUR = 20;

/**
 * A component must span at least this fraction of the shorter detection side.
 * Picked below the labelled grids on train and val (those sit above about half
 * the short side) so a puzzle with app chrome around it still qualifies, while
 * a tiny icon does not.
 */
export const GRID_MIN_SIDE_FRACTION = 0.2;

/**
 * A component may be as large as the longer image side. 1 means the whole frame.
 */
export const GRID_MAX_SIDE_FRACTION = 1;

/** Axis-aligned box of a candidate. Picked to allow moderate foreshortening. */
export const GRID_BBOX_MIN_ASPECT = 0.4;
export const GRID_BBOX_MAX_ASPECT = 2.5;

/** Opposite sides of the quadrilateral. Picked looser than the camera check. */
export const GRID_OPPOSITE_SIDE_MIN = 0.5;
export const GRID_OPPOSITE_SIDE_MAX = 2;

/** Adjacent sides. A square under moderate perspective stays inside this. */
export const GRID_ADJACENT_SIDE_MIN = 0.4;
export const GRID_ADJACENT_SIDE_MAX = 2.5;

/** How many of the largest components to score. The rest are smaller clutter. */
export const GRID_MAX_CANDIDATES = 12;

/** Warp used only to score a quadrilateral. Divisible by 9. */
export const GRID_SCORE_SIZE = 180;

/**
 * A grid line must light this fraction of its row or column.
 * Picked so a broken or anti-aliased line still counts and a text row does not.
 */
export const GRID_LINE_MIN_COVERAGE = 0.7;

/**
 * Some row between two grid lines must be emptier than this, or the band is a
 * solid blob. The check covers the whole cell interior, not the centre: pencil
 * digits sit in the centre and leave a gap against the line.
 */
export const GRID_VALLEY_MAX_COVERAGE = 0.62;


/** How far a line may sit from the ideal 1/9 position, as a fraction of a cell. */
export const GRID_LINE_SEARCH_FRACTION = 0.3;

/**
 * How many of the 20 grid lines (10 horizontal, 10 vertical) must hit.
 * Picked so a real grid with a few weak lines still passes and a rectangle
 * with no internal lines does not (that shape scores 4).
 */
export const GRID_MIN_LINE_HITS = 12;


const LINE_COUNT = 10;


export function findGridCorners(image: Image): CornerPoints | null {
  const best = assessGrid(image);
  return best ? best.corners : null;
}

export interface GridAssessment {
  hits: number;
  corners: CornerPoints;
  /** Connected line region, as opposed to the largest undifferentiated blob. */
  source: "component";
  polarity: "dark-lines" | "light-lines";
}

/**
 * Best grid-like quadrilateral, even when it is below GRID_MIN_LINE_HITS.
 * Returns null when the image has no candidate at all.
 */
export function assessGrid(image: Image): GridAssessment | null {
  const found = [...searchPolarity(image, "dark-lines"), ...searchPolarity(invert(image), "light-lines")];
  return chooseCandidate(found);
}

/**
 * Largest grid-like component. A rectangle with no internal lines stays in the
 * running only when nothing scores GRID_MIN_LINE_HITS, which is how a faint
 * but real grid still wins over a smaller box.
 */
function chooseCandidate(found: GridAssessment[]): GridAssessment | null {
  if (!found.length) return null;
  const gridLike = found.filter((item) => item.hits >= GRID_MIN_LINE_HITS);
  const pool = gridLike.length ? gridLike : found;
  let best = pool[0];
  let bestArea = areaOf(best.corners);
  for (const item of pool) {
    const area = areaOf(item.corners);
    if (area > bestArea) {
      best = item;
      bestArea = area;
    }
  }
  return best;
}

function searchPolarity(grey: Image, polarity: GridAssessment["polarity"]): GridAssessment[] {
  // The light-line pass inverts first, so the lines are dark in `grey` either way.
  // Nearest-neighbour, not a block pool: a val probe at this working size matched
  // 146/200 with nearest samples, and averaging or min-pooling washed the grid out.
  const { image: small, scaleX, scaleY } = downscaleNearest(grey);
  const thresholded = adaptiveThreshold(small.clone(), DETECT_THRESHOLD, DETECT_BLUR);
  const found: GridAssessment[] = [];
  for (const candidate of lineComponents(thresholded)) {
    if (!quadLooksLikeAGrid(candidate.corners)) continue;
    const hits = scoreQuadrilateral(thresholded, candidate.corners);
    found.push({
      hits,
      corners: scaleCorners(candidate.corners, scaleX, scaleY),
      source: "component",
      polarity,
    });
  }
  return found;
}



function areaOf(corners: CornerPoints): number {
  const top = Math.hypot(corners.topRight.x - corners.topLeft.x, corners.topRight.y - corners.topLeft.y);
  const left = Math.hypot(corners.bottomLeft.x - corners.topLeft.x, corners.bottomLeft.y - corners.topLeft.y);
  return top * left;
}

function invert(image: Image): Image {
  const bytes = new Uint8ClampedArray(image.bytes.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = 255 - image.bytes[i];
  return new Image(bytes, image.width, image.height);
}

/**
 * Shrink so the long side is DETECTION_MAX_SIDE. Nearest sample, matching the
 * val probe that recovered frame-filling grids. Area averaging erases one-pixel
 * screenshot lines.
 */
export function downscaleNearest(image: Image): { image: Image; scaleX: number; scaleY: number } {
  const { width, height } = image;
  const long = Math.max(width, height);
  if (long <= DETECTION_MAX_SIDE) return { image, scaleX: 1, scaleY: 1 };
  const scale = DETECTION_MAX_SIDE / long;
  const nw = Math.max(1, Math.round(width * scale));
  const nh = Math.max(1, Math.round(height * scale));
  const bytes = new Uint8ClampedArray(nw * nh);
  const src = image.bytes;
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(height - 1, Math.floor(y / scale));
    const row = sy * width;
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(width - 1, Math.floor(x / scale));
      bytes[y * nw + x] = src[row + sx];
    }
  }
  return { image: new Image(bytes, nw, nh), scaleX: width / nw, scaleY: height / nh };
}


function scaleCorners(corners: CornerPoints, scaleX: number, scaleY: number): CornerPoints {
  const map = (point: Point): Point => ({
    x: point.x * scaleX,
    y: point.y * scaleY,
  });
  return {
    topLeft: map(corners.topLeft),
    topRight: map(corners.topRight),
    bottomLeft: map(corners.bottomLeft),
    bottomRight: map(corners.bottomRight),
  };
}

interface Integral {
  values: Uint32Array;
  stride: number;
  width: number;
  height: number;
}

function buildIntegral(image: Image): Integral {
  const { width, height, bytes } = image;
  const stride = width + 1;
  const values = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const src = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += bytes[src + x] === 255 ? 1 : 0;
      values[(y + 1) * stride + (x + 1)] = rowSum + values[y * stride + (x + 1)];
    }
  }
  return { values, stride, width, height };
}

function rectSum(integral: Integral, x0: number, y0: number, x1: number, y1: number): number {
  const { values, stride } = integral;
  return values[y1 * stride + x1] - values[y0 * stride + x1] - values[y1 * stride + x0] + values[y0 * stride + x0];
}

function scoreAligned(integral: Integral, x: number, y: number, side: number): number {
  const { width, height } = integral;
  if (side < LINE_COUNT || x < 0 || y < 0 || x + side > width || y + side > height) return 0;
  const cell = (side - 1) / 9;
  const search = Math.max(1, Math.round(cell * GRID_LINE_SEARCH_FRACTION));
  let hits = 0;
  let checked = 0;
  for (let horizontal = 0; horizontal < 2; horizontal++) {
    const origin = horizontal ? y : x;
    const spanStart = horizontal ? x : y;
    for (let i = 0; i < LINE_COUNT; i++) {
      checked++;
      if (hits + (LINE_COUNT * 2 - checked + 1) < GRID_MIN_LINE_HITS) return hits;
      const expected = Math.round(origin + i * cell);
      let best = 0;
      for (let delta = -search; delta <= search; delta++) {
        const line = expected + delta;
        if (horizontal) {
          if (line < 0 || line >= height) continue;
          best = Math.max(best, rectSum(integral, spanStart, line, spanStart + side, line + 1));
        } else if (line >= 0 && line < width) {
          best = Math.max(best, rectSum(integral, line, spanStart, line + 1, spanStart + side));
        }
      }
      if (best / side < GRID_LINE_MIN_COVERAGE) continue;
      if (i < 9) {
        const gap0 = Math.round(origin + i * cell + cell * 0.12);
        const gap1 = Math.round(origin + (i + 1) * cell - cell * 0.12);
        let valley = 1;
        for (let line = gap0; line <= gap1; line++) {
          let cover = 1;
          if (horizontal && line >= 0 && line < height) {
            cover = rectSum(integral, spanStart, line, spanStart + side, line + 1) / side;
          } else if (!horizontal && line >= 0 && line < width) {
            cover = rectSum(integral, line, spanStart, line + 1, spanStart + side) / side;
          }
          if (cover < valley) valley = cover;
        }
        if (valley > GRID_VALLEY_MAX_COVERAGE) continue;
      }
      hits++;
    }
  }
  return hits;
}


interface ComponentCandidate {
  corners: CornerPoints;
  area: number;
}

function lineComponents(binary: Image): ComponentCandidate[] {
  const { width, height } = binary;
  const bytes = binary.clone().bytes;
  const minSide = Math.min(width, height) * GRID_MIN_SIDE_FRACTION;
  const maxSide = Math.max(width, height) * GRID_MAX_SIDE_FRACTION;
  const stack = new Int32Array(width * height);
  const members = new Int32Array(width * height);
  const found: ComponentCandidate[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (bytes[start] !== 255) continue;
      let sp = 0;
      let count = 0;
      stack[sp++] = start;
      bytes[start] = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      while (sp > 0) {
        const index = stack[--sp];
        members[count++] = index;
        const px = index % width;
        const py = (index - px) / width;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = py + dy;
          if (ny < 0 || ny >= height) continue;
          const row = ny * width;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx;
            if (nx < 0 || nx >= width) continue;
            const next = row + nx;
            if (bytes[next] === 255) {
              bytes[next] = 0;
              stack[sp++] = next;
            }
          }
        }
      }
      const boxW = maxX - minX;
      const boxH = maxY - minY;
      if (boxW < minSide || boxH < minSide || boxW > maxSide || boxH > maxSide) continue;
      const aspect = boxW / Math.max(boxH, 1);
      if (aspect < GRID_BBOX_MIN_ASPECT || aspect > GRID_BBOX_MAX_ASPECT) continue;
      found.push({
        area: boxW * boxH,
        corners: cornersFromMembers(members, count, width, minX, minY, maxX, maxY),
      });
    }
  }
  found.sort((a, b) => b.area - a.area);
  return found.slice(0, GRID_MAX_CANDIDATES);
}

function cornersFromMembers(
  members: Int32Array,
  count: number,
  width: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): CornerPoints {
  const nearest = (tx: number, ty: number): Point => {
    let best = 0;
    let bestD = Number.MAX_SAFE_INTEGER;
    for (let i = 0; i < count; i++) {
      const index = members[i];
      const x = index % width;
      const y = (index - x) / width;
      const distance = Math.abs(x - tx) + Math.abs(y - ty);
      if (distance < bestD) {
        bestD = distance;
        best = index;
      }
    }
    return { x: best % width, y: (best - (best % width)) / width };
  };
  return {
    topLeft: nearest(minX, minY),
    topRight: nearest(maxX, minY),
    bottomLeft: nearest(minX, maxY),
    bottomRight: nearest(maxX, maxY),
  };
}

function scoreQuadrilateral(binary: Image, corners: CornerPoints): number {
  if (!quadLooksLikeAGrid(corners)) return 0;
  const warped = warpBinary(binary, corners);
  if (!warped) return 0;
  return scoreAligned(buildIntegral(warped), 0, 0, GRID_SCORE_SIZE);
}

function warpBinary(source: Image, corners: CornerPoints): Image | null {
  let transform: ReturnType<typeof findHomographicTransform>;
  try {
    transform = findHomographicTransform(GRID_SCORE_SIZE, corners);
  } catch {
    return null;
  }
  const { a, b, c, d, e, f, g, h } = transform;
  const size = GRID_SCORE_SIZE;
  const result = Image.withSize(size, size);
  const { width, height, bytes } = source;
  for (let y = 0; y < size; y++) {
    const sxPre1 = b * y + c;
    const denomBase = h * y + 1;
    const syPre1 = e * y + f;
    for (let x = 0; x < size; x++) {
      const denom = g * x + denomBase;
      if (denom === 0) continue;
      const sx = Math.floor((a * x + sxPre1) / denom);
      const sy = Math.floor((d * x + syPre1) / denom);
      if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
      result.bytes[y * size + x] = bytes[sy * width + sx];
    }
  }
  return result;
}

function sideLength(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function quadLooksLikeAGrid(corners: CornerPoints): boolean {
  const top = sideLength(corners.topLeft, corners.topRight);
  const bottom = sideLength(corners.bottomLeft, corners.bottomRight);
  const left = sideLength(corners.topLeft, corners.bottomLeft);
  const right = sideLength(corners.topRight, corners.bottomRight);
  if (top < 1 || bottom < 1 || left < 1 || right < 1) return false;
  const opposite = (a: number, b: number) =>
    a >= GRID_OPPOSITE_SIDE_MIN * b && a <= GRID_OPPOSITE_SIDE_MAX * b;
  if (!opposite(top, bottom) || !opposite(left, right)) return false;
  const adjacent = (a: number, b: number) =>
    a >= GRID_ADJACENT_SIDE_MIN * b && a <= GRID_ADJACENT_SIDE_MAX * b;
  if (!adjacent(left, bottom) || !adjacent(right, top)) return false;
  const topY = (corners.topLeft.y + corners.topRight.y) / 2;
  const bottomY = (corners.bottomLeft.y + corners.bottomRight.y) / 2;
  const leftX = (corners.topLeft.x + corners.bottomLeft.x) / 2;
  const rightX = (corners.topRight.x + corners.bottomRight.x) / 2;
  return topY < bottomY && leftX < rightX;
}
