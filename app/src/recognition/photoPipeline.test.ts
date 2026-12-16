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
import { PROCESSING_SIZE, GridNotFoundError, readPuzzlePhoto } from "./photoPipeline";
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
