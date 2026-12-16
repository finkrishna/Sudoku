import { clean } from "./cleanup";
import * as tf from "@tensorflow/tfjs";
import type { CellRecognizer } from "./types";

const size = 20;
const unit = 2 ** 22; // Pillow's fixed-point precision for uint8 resampling

// Pillow BILINEAR widens its triangular filter when reducing an axis.
// Normalize at clipped edges and round to bytes after each pass.
function resizeAxis(src: Uint8Array, length: number, lines: number, vertical: boolean) {
  if (length === size) return src;
  const dst = new Uint8Array(size * lines);
  const scale = length / size;
  const radius = Math.max(1, scale);
  for (let out = 0; out < size; out++) {
    const center = (out + 0.5) * scale;
    const first = Math.max(0, Math.floor(center - radius + 0.5));
    const end = Math.min(length, Math.floor(center + radius + 0.5));
    const weights = [];
    let total = 0;
    for (let i = first; i < end; i++) {
      const w = Math.max(0, 1 - Math.abs((i - center + 0.5) * (1 / radius)));
      weights.push(w);
      total += w;
    }
    const fixed = weights.map(w => Math.round(w / total * unit));
    for (let line = 0; line < lines; line++) {
      let sum = 0;
      for (let i = first; i < end; i++) {
        sum += fixed[i - first] * src[vertical ? i * lines + line : line * length + i];
      }
      dst[vertical ? out * lines + line : line * size + out] = Math.round(sum / unit);
    }
  }
  return dst;
}

export function preprocess({ width, height, data }: Pick<ImageData, "width" | "height" | "data">) {
  const count = width * height;
  if (!width || !height || (data.length !== count && data.length !== count * 4)) {
    throw new Error("Expected a nonempty grayscale or RGBA crop");
  }
  const gray = new Uint8Array(count);
  if (data.length === count) gray.set(data);
  else {
    for (let i = 0; i < count; i++) {
      const j = 4 * i;
      // Pillow convert("L") ignores alpha.
      gray[i] = (19595 * data[j] + 38470 * data[j + 1] + 7471 * data[j + 2] + 32768) >> 16;
    }
  }
  const crop = clean(gray, width, height);
  const rows = resizeAxis(crop.pixels, crop.width, crop.height, false);
  const pixels = resizeAxis(rows, crop.height, size, true);
  return Float32Array.from(pixels, p => 1 - Math.fround(p / 255));
}

let loading: Promise<tf.LayersModel> | undefined;

function getModel() {
  return loading ??= tf.ready()
    .then(() => tf.loadLayersModel(`${import.meta.env?.BASE_URL ?? "/"}models/digits-v2/model.json`))
    .catch(error => {
      loading = undefined;
      throw error;
    });
}

export const digitsV2: CellRecognizer = {
  id: "digits-v2",
  async load() {
    await getModel();
  },
  async recognize(cells) {
    if (!cells.length) return [];
    const model = await getModel();
    const batch = new Float32Array(cells.length * size * size);
    cells.forEach((crop, i) => batch.set(preprocess(crop), i * size * size));
    const output = tf.tidy(() => {
      const input = tf.tensor4d(batch, [cells.length, size, size, 1]);
      return model.predict(input) as tf.Tensor;
    });
    try {
      const scores = await output.data();
      return cells.map((_, i) => {
        const start = i * 10;
        let digit = 0;
        for (let d = 1; d < 10; d++) {
          if (scores[start + d] > scores[start + digit]) digit = d;
        }
        return { digit, confidence: scores[start + digit], kind: "unknown" as const };
      });
    } finally {
      output.dispose();
    }
  },
};
