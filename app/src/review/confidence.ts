/**
 * Highlight a cell when the recognizer's score for its digit is below this
 * value. Picked, provisional: 0.5 is the midpoint of a [0, 1] score, not a
 * cut-off measured on photos. The OCR track will replace it from real-photo
 * evaluation. A score equal to the threshold is not highlighted.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.5;

export function isLowConfidence(
  confidence: number,
  threshold: number = LOW_CONFIDENCE_THRESHOLD
): boolean {
  return !(
    typeof confidence === "number" &&
    Number.isFinite(confidence) &&
    confidence >= threshold
  );
}
