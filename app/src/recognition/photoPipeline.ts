import adaptiveThreshold from "../augmentedReality/imageProcessing/adaptiveThreshold";
import getCornerPoints, { CornerPoints } from "../augmentedReality/imageProcessing/getCornerPoints";
import getLargestConnectedComponent, {
  Point,
} from "../augmentedReality/imageProcessing/getLargestConnectedComponent";
import findHomographicTransform from "../augmentedReality/imageProcessing/findHomographicTransform";
import extractSquareFromRegion from "../augmentedReality/imageProcessing/applyHomographicTransform";
import Image from "../augmentedReality/imageProcessing/Image";
import type { CellReading, CellRecognizer } from "../ocr/types";
import { loadRecognizer } from "./config";

/** Same working size as Processor. Divisible by 9 so every cell crop is an integer square. */
export const PROCESSING_SIZE = 900;

const THRESHOLD = 20;
const BLUR = 20;

export class GridNotFoundError extends Error {
  readonly code = "grid_not_found" as const;
  constructor() {
    super("No Sudoku grid was found in the image");
    this.name = "GridNotFoundError";
  }
}

export interface PhotoRead {
  cells: CellReading[];
  crops: ImageData[];
  corners: CornerPoints;
}

function sideLength(p1: Point, p2: Point) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Same corner checks as Processor.sanityCheckCorners. */
function cornersLookLikeAGrid(corners: CornerPoints) {
  const top = sideLength(corners.topLeft, corners.topRight);
  const left = sideLength(corners.topLeft, corners.bottomLeft);
  const right = sideLength(corners.topRight, corners.bottomRight);
  const bottom = sideLength(corners.bottomLeft, corners.bottomRight);
  if (top < 0.5 * bottom || top > 1.5 * bottom) return false;
  if (left < 0.7 * right || left > 1.3 * right) return false;
  if (left < 0.5 * bottom || left > 1.5 * bottom) return false;
  return true;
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
  const thresholded = adaptiveThreshold(image.clone(), THRESHOLD, BLUR);
  const minDim = Math.min(image.width, image.height);
  const region = getLargestConnectedComponent(thresholded, {
    minAspectRatio: 0.5,
    maxAspectRatio: 1.5,
    minSize: minDim * 0.3,
    maxSize: minDim * 0.9,
  });
  if (!region) return null;
  const corners = getCornerPoints(region);
  if (!cornersLookLikeAGrid(corners)) return null;
  const transform = findHomographicTransform(PROCESSING_SIZE, corners);
  const square = extractSquareFromRegion(image, PROCESSING_SIZE, transform);
  return { square, corners };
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
