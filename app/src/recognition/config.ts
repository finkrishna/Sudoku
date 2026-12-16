import type { CellRecognizer } from "../ocr/types";

/**
 * The only place the still-image path chooses a CellRecognizer.
 * "digits-v2" is Sol's handwriting model (app/src/ocr/digitsV2.ts).
 * "upstream-printed-v1" is the printed-font model shipped with the fork.
 *
 * Both recognizers import TensorFlow.js. The import stays dynamic so the
 * first script can paint before that library is downloaded.
 */
export const RECOGNIZER_IDS = ["digits-v2", "upstream-printed-v1"] as const;

export type RecognizerId = (typeof RECOGNIZER_IDS)[number];

export const RECOGNIZER_ID: RecognizerId = "digits-v2";

export async function loadRecognizer(id: RecognizerId = RECOGNIZER_ID): Promise<CellRecognizer> {
  if (id === "digits-v2") {
    const { digitsV2 } = await import("../ocr/digitsV2");
    return digitsV2;
  }
  const { upstreamRecognizer } = await import("./upstreamRecognizer");
  return upstreamRecognizer;
}
