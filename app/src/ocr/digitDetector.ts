import { digitsV2 } from "./digitsV2";
import type { DigitDetection, DigitDetector, Box } from "./types";

type GrayImage = { width: number; height: number; pixels: Uint8Array };

function grayImage(image: ImageData): GrayImage {
  const count = image.width * image.height;
  if (!image.width || !image.height || (image.data.length !== count && image.data.length !== count * 4))
    throw new Error("Expected a nonempty grayscale or RGBA image");
  const pixels = new Uint8Array(count);
  if (image.data.length === count) pixels.set(image.data);
  else for (let i = 0; i < count; i++) {
    const j = i * 4;
    pixels[i] = (19595 * image.data[j] + 38470 * image.data[j + 1] + 7471 * image.data[j + 2] + 32768) >> 16;
  }
  return { width: image.width, height: image.height, pixels };
}

function crop(g: GrayImage, box: Box): ImageData {
  const data = new Uint8ClampedArray(box.w * box.h);
  for (let y = 0; y < box.h; y++)
    data.set(g.pixels.subarray((box.y + y) * g.width + box.x, (box.y + y) * g.width + box.x + box.w), y * box.w);
  return { data, width: box.w, height: box.h, colorSpace: "srgb" } as ImageData;
}

/** Stage-2 reader for an isolated grid. It deliberately removes long projections before blobs. */
export const digitDetector: DigitDetector = {
  id: "digits-v2-components",
  async load() { await digitsV2.load(); },
  async detect(image, cellSizeHint) {
    const g = grayImage(image);
    const cell = cellSizeHint ?? Math.min(g.width, g.height) / 9;
    const sorted = Array.from(g.pixels).sort((a, b) => a - b);
    const paper = sorted[Math.floor(sorted.length * 0.75)] ?? 255;
    const cutoff = paper * 0.72;
    const ink = new Uint8Array(g.pixels.length);
    const rows = new Uint16Array(g.height), cols = new Uint16Array(g.width);
    for (let i = 0; i < g.pixels.length; i++) if (g.pixels[i] < cutoff) {
      ink[i] = 1; rows[Math.floor(i / g.width)]++; cols[i % g.width]++;
    }
    // A grid stroke occupies a large fraction of its projection. Remove its whole band,
    // including a one-pixel halo, so intersections cannot become connected-component digits.
    const lineRows = rows.map(n => n > g.width * 0.35 ? 1 : 0);
    const lineCols = cols.map(n => n > g.height * 0.35 ? 1 : 0);
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++)
      if (lineRows[y] || lineCols[x] || lineRows[y - 1] || lineRows[y + 1] || lineCols[x - 1] || lineCols[x + 1]) ink[y * g.width + x] = 0;

    const seen = new Uint8Array(ink.length);
    const boxes: Box[] = [];
    for (let start = 0; start < ink.length; start++) {
      if (!ink[start] || seen[start]) continue;
      const queue = [start]; seen[start] = 1; let minX = g.width, minY = g.height, maxX = 0, maxY = 0;
      for (let q = 0; q < queue.length; q++) {
        const p = queue[q], x = p % g.width, y = Math.floor(p / g.width);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        for (let yy = Math.max(0, y - 1); yy <= Math.min(g.height - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(g.width - 1, x + 1); xx++) {
          const n = yy * g.width + xx;
          if (ink[n] && !seen[n]) { seen[n] = 1; queue.push(n); }
        }
      }
      const w = maxX - minX + 1, h = maxY - minY + 1;
      if (queue.length >= 3 && h >= cell * 0.12 && w >= cell * 0.04 && h <= cell * 1.05 && w <= cell * 0.9)
        boxes.push({ x: minX, y: minY, w, h });
    }
    const readings = await digitsV2.recognize(boxes.map(b => crop(g, b)));
    // Filter keeps the component index. Mapping the filtered array by its new index
    // attached later boxes to earlier digits.
    return readings.flatMap((r, i) => r.digit === 0 ? [] : [{
      ...r,
      box: boxes[i],
      size: boxes[i].h >= cell * 0.45 ? "main" as const : boxes[i].h <= cell * 0.35 ? "small" as const : "unsure" as const,
    }]);
  },
};

export default digitDetector;
