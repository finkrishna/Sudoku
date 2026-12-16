/**
 * @vitest-environment jsdom
 *
 * The committed fixture is a rendered grid (see its PNG comment). It is not a photograph.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { CellRecognizer } from "../ocr/types";
import { RECOGNIZER_ID, loadRecognizer } from "./config";
import { decodeGreyPng, encodeGreyPng, renderSyntheticGrid } from "./greyPng";
import { CELL_CROP_SIZE, cropsFromAlignedGrid, planCellCuts } from "./cellAlign";
import { PROCESSING_SIZE, GridNotFoundError, readPuzzlePhoto } from "./photoPipeline";
import { findGridCorners } from "./gridDetect";
import { UPSTREAM_BLANK_CONFIDENCE, findDigitImage, upstreamRecognizer } from "./upstreamRecognizer";
import Image from "../augmentedReality/imageProcessing/Image";

function fixturePath() {
  const spec = import.meta.url;
  const dir = spec.startsWith("file:") ? dirname(fileURLToPath(spec)) : dirname(spec);
  return join(dir, "fixtures", "synthetic-grid.png");
}

const fixtureBytes = readFileSync(fixturePath());

function installImagePolyfill() {
  // This jsdom build has neither ImageData nor Blob.arrayBuffer.
  if (typeof globalThis.ImageData === "undefined") {
    globalThis.ImageData = class ImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, height?: number) {
        if (typeof dataOrWidth === "number") {
          this.width = dataOrWidth;
          this.height = widthOrHeight;
          this.data = new Uint8ClampedArray(this.width * this.height * 4);
        } else {
          this.width = widthOrHeight;
          this.height = height ?? dataOrWidth.length / (4 * widthOrHeight);
          this.data = dataOrWidth;
        }
      }
    } as unknown as typeof globalThis.ImageData;
  }

  const impl = async (blob: Blob, options?: ImageBitmapOptions) => {
    if (options?.imageOrientation !== "from-image") {
      throw new Error("the pipeline must request imageOrientation from-image");
    }
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const decoded = decodeGreyPng(bytes);
    const data = new Uint8ClampedArray(decoded.width * decoded.height * 4);
    for (let i = 0; i < decoded.grey.length; i++) {
      const value = decoded.grey[i];
      data[i * 4] = value;
      data[i * 4 + 1] = value;
      data[i * 4 + 2] = value;
      data[i * 4 + 3] = 255;
    }
    const pixels = new ImageData(data, decoded.width, decoded.height);
    return { width: decoded.width, height: decoded.height, pixels, close() {} };
  };
  globalThis.createImageBitmap = impl as typeof createImageBitmap;

  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind !== "2d") return null;
    const canvas = this;
    let drawn: ImageData | null = null;
    return {
      drawImage(
        source: { pixels?: ImageData },
        dx: number,
        dy: number,
        dw?: number,
        dh?: number
      ) {
        if (dx !== 0 || dy !== 0 || !source.pixels) {
          throw new Error("test canvas only copies a full bitmap at 0,0");
        }
        if (dw !== canvas.width || dh !== canvas.height) {
          throw new Error("test canvas does not scale");
        }
        drawn = source.pixels;
      },
      getImageData(sx: number, sy: number, sw: number, sh: number) {
        if (!drawn || sx !== 0 || sy !== 0 || sw !== drawn.width || sh !== drawn.height) {
          throw new Error("test canvas only reads back the full image");
        }
        return new ImageData(new Uint8ClampedArray(drawn.data), drawn.width, drawn.height);
      },
    } as CanvasRenderingContext2D;
  } as typeof HTMLCanvasElement.prototype.getContext;
}

installImagePolyfill();

function square(size: number, paint: (bytes: Uint8ClampedArray) => void) {
  const bytes = new Uint8ClampedArray(size * size);
  bytes.fill(255);
  paint(bytes);
  return new Image(bytes, size, size);
}

describe("still-image pipeline", () => {
  it("reads the synthetic fixture as a grid of 81 crops", async () => {
    const decoded = decodeGreyPng(new Uint8Array(fixtureBytes));
    const rendered = renderSyntheticGrid();
    expect(decoded.comment).toContain("synthetic");
    expect(decoded.comment).not.toContain("photograph of");
    expect(decoded.width).toBe(rendered.width);
    expect(decoded.height).toBe(rendered.height);
    expect(Array.from(decoded.grey)).toEqual(Array.from(rendered.grey));

    let seen = 0;
    const recognizer: CellRecognizer = {
      id: "test-stub",
      async load() {},
      async recognize(cells) {
        seen = cells.length;
        return cells.map(() => ({ digit: 0, confidence: 1, kind: "unknown" as const }));
      },
    };

    const file = new File([fixtureBytes], "synthetic-grid.png", { type: "image/png" });
    const result = await readPuzzlePhoto(file, { recognizer });

    expect(result.crops).toHaveLength(81);
    expect(result.cells).toHaveLength(81);
    expect(seen).toBe(81);
    const cell = PROCESSING_SIZE / 9;
    let dark = 0;
    for (const crop of result.crops) {
      expect(crop.width).toBe(cell);
      expect(crop.height).toBe(cell);
      for (let i = 0; i < crop.data.length; i += 4) {
        if (crop.data[i + 1] < 128) dark++;
      }
    }
    expect(dark).toBeGreaterThan(0);
    const points = [
      result.corners.topLeft,
      result.corners.topRight,
      result.corners.bottomLeft,
      result.corners.bottomRight,
    ];
    expect(new Set(points.map((point) => `${point.x},${point.y}`)).size).toBe(4);
  });

  it("throws a typed error when the image has no grid", async () => {
    const width = 800;
    const height = 1000;
    const png = encodeGreyPng(width, height, new Uint8Array(width * height).fill(255), "synthetic blank");
    const recognizer: CellRecognizer = {
      id: "test-stub",
      async load() {},
      async recognize() {
        throw new Error("recognizer must not run when no grid is found");
      },
    };
    const file = new File([new Uint8Array(png)], "blank.png", { type: "image/png" });
    await expect(readPuzzlePhoto(file, { recognizer })).rejects.toBeInstanceOf(GridNotFoundError);
  });

  it("selects digits-v2 unless the config id is the upstream fallback", async () => {
    expect(RECOGNIZER_ID).toBe("digits-v2");
    expect((await loadRecognizer()).id).toBe("digits-v2");
    expect((await loadRecognizer("upstream-printed-v1")).id).toBe(upstreamRecognizer.id);
  });
});

function paintStraightGrid(
  width: number,
  height: number,
  x0: number,
  y0: number,
  grid: number,
  thickness: number,
  ink: number,
  paper: number
) {
  const bytes = new Uint8ClampedArray(width * height);
  bytes.fill(paper);
  const cell = grid / 9;
  const plot = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < width && y < height) bytes[y * width + x] = ink;
  };
  for (let i = 0; i <= 9; i++) {
    const yLine = Math.round(y0 + i * cell);
    const xLine = Math.round(x0 + i * cell);
    for (let t = 0; t < thickness; t++) {
      for (let x = Math.round(x0); x < x0 + grid; x++) plot(x, yLine + t);
      for (let y = Math.round(y0); y < y0 + grid; y++) plot(xLine + t, y);
    }
  }
  return new Image(bytes, width, height);
}

function cornerDistance(
  found: { x: number; y: number },
  expected: { x: number; y: number }
) {
  return Math.hypot(found.x - expected.x, found.y - expected.y);
}

describe("grid detection", () => {
  it("finds a grid that fills the frame", () => {
    const size = 360;
    const margin = 2;
    const grid = size - margin * 2;
    const found = findGridCorners(paintStraightGrid(size, size, margin, margin, grid, 3, 0, 255));
    expect(found).not.toBeNull();
    expect(cornerDistance(found!.topLeft, { x: margin, y: margin })).toBeLessThan(grid * 0.05);
    expect(cornerDistance(found!.bottomRight, { x: margin + grid, y: margin + grid })).toBeLessThan(grid * 0.05);
  });

  it("finds light lines on a dark background", () => {
    const size = 360;
    const margin = 30;
    const grid = 280;
    const found = findGridCorners(paintStraightGrid(size, size, margin, margin, grid, 3, 255, 20));
    expect(found).not.toBeNull();
    expect(cornerDistance(found!.topLeft, { x: margin, y: margin })).toBeLessThan(grid * 0.05);
    expect(cornerDistance(found!.bottomRight, { x: margin + grid, y: margin + grid })).toBeLessThan(grid * 0.05);
  });

  it("prefers a grid over a larger solid blob", () => {
    const width = 520;
    const height = 520;
    const bytes = new Uint8ClampedArray(width * height);
    bytes.fill(255);
    for (let y = 10; y < 250; y++) {
      for (let x = 10; x < 250; x++) bytes[y * width + x] = 0;
    }
    const grid = paintStraightGrid(width, height, 300, 300, 180, 3, 0, 255);
    for (let i = 0; i < bytes.length; i++) {
      if (grid.bytes[i] === 0) bytes[i] = 0;
    }
    const found = findGridCorners(new Image(bytes, width, height));
    expect(found).not.toBeNull();
    expect(cornerDistance(found!.topLeft, { x: 300, y: 300 })).toBeLessThan(24);
    expect(found!.topLeft.x).toBeGreaterThan(200);
    expect(found!.topLeft.y).toBeGreaterThan(200);
  });

  it("finds a moderately perspective grid", () => {
    const width = 420;
    const height = 480;
    const bytes = new Uint8ClampedArray(width * height);
    bytes.fill(240);
    const tl = { x: 50, y: 80 };
    const tr = { x: 350, y: 46 };
    const bl = { x: 28, y: 400 };
    const br = { x: 380, y: 430 };
    const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
    const plot = (x: number, y: number) => {
      const xi = Math.round(x);
      const yi = Math.round(y);
      if (xi >= 0 && yi >= 0 && xi < width && yi < height) bytes[yi * width + xi] = 0;
    };
    const stroke = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
      for (let s = 0; s <= steps; s++) {
        const p = lerp(a, b, s / steps);
        for (let t = -1; t <= 1; t++) plot(p.x + t, p.y);
        for (let t = -1; t <= 1; t++) plot(p.x, p.y + t);
      }
    };
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      stroke(lerp(tl, bl, t), lerp(tr, br, t));
      stroke(lerp(tl, tr, t), lerp(bl, br, t));
    }
    const found = findGridCorners(new Image(bytes, width, height));
    expect(found).not.toBeNull();
    expect(cornerDistance(found!.topLeft, tl)).toBeLessThan(20);
    expect(cornerDistance(found!.topRight, tr)).toBeLessThan(20);
    expect(cornerDistance(found!.bottomLeft, bl)).toBeLessThan(20);
    expect(cornerDistance(found!.bottomRight, br)).toBeLessThan(20);
  });

  it("pulls a corner off a spur and back onto the outer border", () => {
    const width = 420;
    const height = 420;
    const margin = 70;
    const grid = 280;
    const image = paintStraightGrid(width, height, margin, margin, grid, 3, 0, 255);
    const bytes = image.bytes;
    const tip = { x: margin - 36, y: margin - 36 };
    const steps = 40;
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(margin + ((tip.x - margin) * s) / steps);
      const y = Math.round(margin + ((tip.y - margin) * s) / steps);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = x + dx;
          const py = y + dy;
          if (px >= 0 && py >= 0 && px < width && py < height) bytes[py * width + px] = 0;
        }
      }
    }
    const found = findGridCorners(image);
    expect(found).not.toBeNull();
    expect(cornerDistance(found!.topLeft, { x: margin, y: margin })).toBeLessThan(grid * 0.05);
    expect(cornerDistance(found!.topLeft, tip)).toBeGreaterThan(20);
  });
});

function paintAlignedGrid(
  yLine: (index: number, x: number) => number,
  xLine: (index: number, y: number) => number
) {
  const size = PROCESSING_SIZE;
  const bytes = new Uint8ClampedArray(size * size);
  bytes.fill(255);
  const ink = (x: number, y: number) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi >= 0 && yi >= 0 && xi < size && yi < size) bytes[yi * size + xi] = 0;
  };
  const place = (value: number) => Math.min(size - 1, Math.max(0, value));
  for (let i = 0; i <= 9; i++) {
    for (let x = 0; x < size; x++) {
      const y = place(yLine(i, x));
      for (let t = -1; t <= 1; t++) ink(x, y + t);
    }
    for (let y = 0; y < size; y++) {
      const x = place(xLine(i, y));
      for (let t = -1; t <= 1; t++) ink(x + t, y);
    }
  }
  return new Image(bytes, size, size);
}

function paintBlob(image: Image, cx: number, cy: number, radius: number) {
  const { bytes, width, height } = image;
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      if (x >= 0 && y >= 0 && x < width && y < height) bytes[y * width + x] = 0;
    }
  }
}

function interiorCentroid(crop: ImageData, margin: number) {
  let weight = 0;
  let sx = 0;
  let sy = 0;
  for (let y = margin; y < crop.height - margin; y++) {
    for (let x = margin; x < crop.width - margin; x++) {
      const ink = 255 - crop.data[(y * crop.width + x) * 4 + 1];
      if (ink < 40) continue;
      sx += x * ink;
      sy += y * ink;
      weight += ink;
    }
  }
  return { x: sx / weight, y: sy / weight, weight };
}

describe("grid-line cell cuts", () => {
  const cell = PROCESSING_SIZE / 9;

  it("keeps the recognizer crop size and falls back when there are no lines", () => {
    expect(CELL_CROP_SIZE).toBe(cell);
    const blank = new Image(new Uint8ClampedArray(PROCESSING_SIZE * PROCESSING_SIZE).fill(240), PROCESSING_SIZE, PROCESSING_SIZE);
    expect(planCellCuts(blank).mode).toBe("uniform");
    const crops = cropsFromAlignedGrid(blank);
    expect(crops).toHaveLength(81);
    expect(crops[0].width).toBe(CELL_CROP_SIZE);
    expect(crops[0].height).toBe(CELL_CROP_SIZE);
    expect(crops[0].data[0]).toBe(240);
  });

  it("uses the uniform split when the lines already sit on a 1/9 grid", () => {
    const even = paintAlignedGrid(
      (index) => index * cell,
      (index) => index * cell
    );
    expect(planCellCuts(even).mode).toBe("uniform");
  });

  it("centres a mark that sits in a bowed, uneven cell", () => {
    const bow = 20;
    const vertical = Array.from({ length: 10 }, (_, index) => 20 + index * 95);
    const image = paintAlignedGrid(
      (index, x) => 15 + index * 96 + bow * 4 * (x / PROCESSING_SIZE) * (1 - x / PROCESSING_SIZE),
      (index) => vertical[index]
    );
    const row = 4;
    const col = 0;
    const midX = (vertical[col] + vertical[col + 1]) / 2;
    const yAt = (index: number) =>
      15 + index * 96 + bow * 4 * (midX / PROCESSING_SIZE) * (1 - midX / PROCESSING_SIZE);
    const midY = (yAt(row) + yAt(row + 1)) / 2;
    paintBlob(image, midX, midY, 14);

    const plan = planCellCuts(image);
    expect(plan.mode).toBe("lines");
    const crop = cropsFromAlignedGrid(image)[row * 9 + col];
    const center = interiorCentroid(crop, 10);
    expect(center.weight).toBeGreaterThan(0);
    expect(Math.abs(center.x - CELL_CROP_SIZE / 2)).toBeLessThan(12);
    expect(Math.abs(center.y - CELL_CROP_SIZE / 2)).toBeLessThan(12);
  });
});

describe("upstream blank detection", () => {
  it("treats an empty cell as blank and a tall central mark as a digit", () => {
    const empty = square(100, () => {});
    expect(findDigitImage(empty)).toBeNull();

    const borders = square(100, (bytes) => {
      for (let i = 0; i < 100; i++) {
        for (let t = 0; t < 4; t++) {
          bytes[t * 100 + i] = 0;
          bytes[(99 - t) * 100 + i] = 0;
          bytes[i * 100 + t] = 0;
          bytes[i * 100 + (99 - t)] = 0;
        }
      }
    });
    expect(findDigitImage(borders)).toBeNull();

    const marked = square(100, (bytes) => {
      for (let y = 25; y < 80; y++) {
        for (let x = 40; x < 55; x++) bytes[y * 100 + x] = 0;
      }
    });
    const digit = findDigitImage(marked);
    expect(digit).not.toBeNull();
    expect(digit!.width).toBeGreaterThan(0);
    expect(digit!.height).toBeGreaterThan(0);
  });

  it("returns a blank reading without calling the printed model", async () => {
    const crop = new ImageData(20, 20);
    crop.data.fill(255);
    const readings = await upstreamRecognizer.recognize([crop]);
    expect(readings).toEqual([
      { digit: 0, confidence: UPSTREAM_BLANK_CONFIDENCE, kind: "unknown" },
    ]);
  });
});
