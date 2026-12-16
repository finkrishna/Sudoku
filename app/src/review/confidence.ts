/**
 * Highlight a cell when the recognizer's score for its digit is below this
 * value. VAL-DERIVED on Lexski real images (S8), uncalibrated. A score equal
 * to the threshold is not highlighted.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.77;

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
