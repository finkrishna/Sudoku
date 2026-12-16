import { clean } from "./cleanup";
import * as tf from "@tensorflow/tfjs";
import type { CellRecognizer } from "./types";

const size = 20;
const kindThreshold = 0.5; // Strict majority, see MODEL_CONTRACT.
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

export function preprocess({ width, height, data }: Pick<ImageData, "width" | "height" | "data">, options?: Parameters<typeof clean>[3]) {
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
  const crop = clean(gray, width, height, options);
  const rows = resizeAxis(crop.pixels, crop.width, crop.height, false);
  const pixels = resizeAxis(rows, crop.height, size, true);
  return Float32Array.from(pixels, p => 1 - Math.fround(p / 255));
}

const base = `${import.meta.env?.BASE_URL ?? "/"}models/digits-v2/`;
let loading: Promise<{ model: tf.LayersModel; weights: Float32Array }> | undefined;

async function loadModels() {
  await tf.ready();
  const response = await fetch(base + "kind.bin");
  if (!response.ok) throw new Error("Cannot load kind weights");
  const weights = new Float32Array(await response.arrayBuffer());
  if (weights.length !== 401 * 64 + 65 * 32 + 33 * 3) throw new Error("Invalid kind weights");
  const model = await tf.loadLayersModel(base + "model.json");
  return { model, weights };
}

function getModel() {
  return loading ??= loadModels().catch(error => {
    loading = undefined;
    throw error;
  });
}

// Row-major dense kernels followed by biases, matching train_kind.py.
export function kindScores(input: Float32Array, weights: Float32Array) {
  let offset = 0;
  for (const width of [64, 32, 3]) {
    const bias = offset + input.length * width;
    const output = weights.slice(bias, bias + width);
    for (const x of input) {
      for (let j = 0; j < width; j++) output[j] += x * weights[offset++];
    }
    offset += width;
    input = width === 3 ? output : output.map(x => Math.max(0, x));
  }
  const max = Math.max(...input);
  const exp = input.map(x => Math.exp(x - max));
  const sum = exp.reduce((a, b) => a + b);
  return exp.map(x => x / sum);
}

export const digitsV2: CellRecognizer = {
  id: "digits-v2",
  async load() {
    await getModel();
  },
  async recognize(cells) {
    if (!cells.length) return [];
    const { model, weights } = await getModel();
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
        const confidence = scores[start + digit];
        if (!digit) return { digit, confidence, kind: "unknown" as const };
        const [printed, handwritten] = kindScores(batch.subarray(i * 400, (i + 1) * 400), weights);
        const kind: "printed" | "handwritten" | "unknown" = printed > kindThreshold ? "printed" : handwritten > kindThreshold ? "handwritten" : "unknown";
        return { digit, confidence, kind };
      });
    } finally {
      output.dispose();
    }
  },
};
