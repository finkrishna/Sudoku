import { CornerPoints } from "../augmentedReality/imageProcessing/getCornerPoints";
import findHomographicTransform from "../augmentedReality/imageProcessing/findHomographicTransform";
import extractSquareFromRegion from "../augmentedReality/imageProcessing/applyHomographicTransform";
import Image from "../augmentedReality/imageProcessing/Image";
import type { CellReading, CellRecognizer } from "../ocr/types";
import { loadRecognizer } from "./config";
import { findGridCorners } from "./gridDetect";

/** Same working size as Processor. Divisible by 9 so every cell crop is an integer square. */
export const PROCESSING_SIZE = 900;

export const GRID_NOT_FOUND_MESSAGE =
  "No Sudoku grid was found in the image. Fill the frame with the puzzle, avoid glare, or crop the screenshot to the grid.";

export class GridNotFoundError extends Error {
  readonly code = "grid_not_found" as const;
  constructor() {
    super(GRID_NOT_FOUND_MESSAGE);
    this.name = "GridNotFoundError";
  }
}

export interface PhotoRead {
  cells: CellReading[];
  crops: ImageData[];
  corners: CornerPoints;
}

function greyFromBitmap(bitmap: ImageBitmap): Image {
  const { width, height } = bitmap;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("2D canvas is not available");
  }
  context.drawImage(bitmap, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  const bytes = new Uint8ClampedArray(width * height);
  for (let i = 0; i < bytes.length; i++) {
    // captureImage keeps the green channel and drops red and blue.
    bytes[i] = imageData.data[i * 4 + 1];
  }
  return new Image(bytes, width, height);
}

function locateGrid(image: Image): { square: Image; corners: CornerPoints } | null {
  const corners = findGridCorners(image);
  if (!corners) return null;
  const transform = findHomographicTransform(PROCESSING_SIZE, corners);
  const square = extractSquareFromRegion(image, PROCESSING_SIZE, transform);
  return { square, corners };
}

/** Green-channel grey image in, full-resolution corners out. Used by the detection harness. */
export function detectGridCorners(
  grey: Uint8ClampedArray,
  width: number,
  height: number
): CornerPoints | null {
  return findGridCorners(new Image(grey, width, height));
}

function cropsFromSquare(square: Image): ImageData[] {
  const cell = PROCESSING_SIZE / 9;
  const crops: ImageData[] = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const sub = square.subImage(col * cell, row * cell, (col + 1) * cell, (row + 1) * cell);
      crops.push(sub.toImageData());
    }
  }
  return crops;
}

/**
 * Still-image path. `imageOrientation: "from-image"` makes the browser honour EXIF rotation.
 * Pass `recognizer` only to substitute one in a test. Production uses config.ts.
 */
export async function readPuzzlePhoto(
  file: Blob,
  options?: { recognizer?: CellRecognizer }
): Promise<PhotoRead> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const located = locateGrid(greyFromBitmap(bitmap));
    if (!located) throw new GridNotFoundError();
    const crops = cropsFromSquare(located.square);
    const recognizer = options?.recognizer ?? (await loadRecognizer());
    await recognizer.load();
    const cells = await recognizer.recognize(crops);
    if (cells.length !== crops.length) {
      throw new Error(
        `Recognizer "${recognizer.id}" returned ${cells.length} readings for ${crops.length} crops`
      );
    }
    return { cells, crops, corners: located.corners };
  } finally {
    bitmap.close();
  }
}
