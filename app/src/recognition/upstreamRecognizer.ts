import adaptiveThreshold from "../augmentedReality/imageProcessing/adaptiveThreshold";
import { getConnectedComponent } from "../augmentedReality/imageProcessing/getLargestConnectedComponent";
import Image from "../augmentedReality/imageProcessing/Image";
import type { CellReading, CellRecognizer } from "../ocr/types";

/**
 * Picked, not measured. The printed model has no blank class and no score for
 * "empty". extractBoxes-style detection either finds a component or it does not.
 * A blank reading uses this confidence. It is not a probability from the network.
 */
export const UPSTREAM_BLANK_CONFIDENCE = 1;

const THRESHOLD = 20;
const BLUR = 20;

function cropToGrey(crop: ImageData): Image {
  const { width, height, data } = crop;
  const bytes = new Uint8ClampedArray(width * height);
  if (data.length === width * height) {
    bytes.set(data);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      // Same channel captureImage keeps. These crops are already grey in every channel.
      bytes[i] = data[i * 4 + 1];
    }
  }
  return new Image(bytes, width, height);
}

/**
 * One cell of extractBoxes. The cuts are that function's cuts, not new ones:
 * ignore a 1/5 margin, then keep a component with more than 10 points,
 * narrower and shorter than the cell, wider than 1/10 of the cell and
 * taller than 1/3 of the cell. Threshold and blur match Processor (20, 20).
 * Returns the padded greyscale digit image, or null when the cell is blank.
 */
export function findDigitImage(grey: Image): Image | null {
  const size = grey.width;
  if (size === 0 || grey.height !== size) {
    throw new Error("findDigitImage expects a non-empty square cell");
  }
  const thresholded = adaptiveThreshold(grey.clone(), THRESHOLD, BLUR);
  const searchSize = size / 5;
  let minX = Number.MAX_SAFE_INTEGER;
  let minY = Number.MAX_SAFE_INTEGER;
  let maxX = 0;
  let maxY = 0;
  let pointsCount = 0;
  const searchX2 = size - searchSize;
  const searchY2 = size - searchSize;
  for (let searchY = searchSize; searchY < searchY2; searchY++) {
    for (let searchX = searchSize; searchX < searchX2; searchX++) {
      if (thresholded.bytes[searchY * size + searchX] === 255) {
        const component = getConnectedComponent(thresholded, searchX, searchY);
        const foundWidth = component.bounds.bottomRight.x - component.bounds.topLeft.x;
        const foundHeight = component.bounds.bottomRight.y - component.bounds.topLeft.y;
        if (component.points.length > 10 && foundWidth < size && foundHeight < size) {
          minX = Math.min(minX, component.bounds.topLeft.x);
          minY = Math.min(minY, component.bounds.topLeft.y);
          maxX = Math.max(maxX, component.bounds.bottomRight.x);
          maxY = Math.max(maxY, component.bounds.bottomRight.y);
          pointsCount += component.points.length;
        }
      }
    }
  }
  const foundWidth = maxX - minX;
  const foundHeight = maxY - minY;
  if (
    pointsCount > 10 &&
    foundWidth < size &&
    foundHeight < size &&
    foundWidth > size / 10 &&
    foundHeight > size / 3
  ) {
    return grey.subImage(
      Math.max(0, minX - 2),
      Math.max(0, minY - 2),
      Math.min(size - 1, maxX + 2),
      Math.min(size - 1, maxY + 2)
    );
  }
  return null;
}

export const upstreamRecognizer: CellRecognizer = {
  id: "upstream-printed-v1",
  async load() {
    await import("../augmentedReality/imageRecognition/tensorflow");
  },
  async recognize(cells) {
    const readings: CellReading[] = cells.map(() => ({
      digit: 0,
      confidence: UPSTREAM_BLANK_CONFIDENCE,
      kind: "unknown",
    }));
    const found: { index: number; image: Image }[] = [];
    cells.forEach((crop, index) => {
      const digitImage = findDigitImage(cropToGrey(crop));
      if (digitImage) found.push({ index, image: digitImage });
    });
    if (found.length === 0) return readings;
    const { predictDigits } = await import("../augmentedReality/imageRecognition/tensorflow");
    const predicted = await predictDigits(found.map((item) => item.image));
    found.forEach((item, index) => {
      readings[item.index] = {
        digit: predicted[index].digit,
        confidence: predicted[index].confidence,
        kind: "unknown",
      };
    });
    return readings;
  },
};
