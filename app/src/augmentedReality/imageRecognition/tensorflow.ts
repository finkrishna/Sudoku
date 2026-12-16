import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-wasm";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import { PuzzleBox } from "../imageProcessing/extractBoxes";
import Image from "../imageProcessing/Image";
import wasmPath from "@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url";
import wasmSimdPath from "@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url";
import wasmThreadedSimdPath from "@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url";

// Vite emits each binary as its own asset. The 4.x backend chooses vanilla,
// SIMD, or threaded-SIMD at runtime, so every filename has to be mapped.
setWasmPaths({
  "tfjs-backend-wasm.wasm": wasmPath,
  "tfjs-backend-wasm-simd.wasm": wasmSimdPath,
  "tfjs-backend-wasm-threaded-simd.wasm": wasmThreadedSimdPath,
});

const MODEL_URL = `${import.meta.env.BASE_URL}tfjs_model/model.json`;

const CLASSES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const IMAGE_SIZE = 20;
let _model: tf.LayersModel = undefined;
let modelLoadingPromise: Promise<tf.LayersModel> = undefined;

async function loadModel() {
  if (_model) {
    return _model;
  }
  if (modelLoadingPromise) {
    return modelLoadingPromise;
  }
  modelLoadingPromise = new Promise(async (resolve, reject) => {
    await tf.setBackend("wasm");
    _model = await tf.loadLayersModel(MODEL_URL);
    resolve(_model);
  });
}
loadModel().then(() => console.log("Model Loaded", console.error));

function topScore(values: number[]) {
  let maxProb = 0;
  let maxIndex = 0;
  values.forEach((value, index) => {
    if (value > maxProb) {
      maxProb = value;
      maxIndex = index;
    }
  });
  return { digit: CLASSES[maxIndex], confidence: maxProb };
}

/**
 * Work out what the class should be from the results of the neural network prediction
 * @param logits
 */
export async function getClasses(logits: tf.Tensor<tf.Rank>) {
  const logitsArray = (await logits.array()) as number[][];
  return logitsArray.map((values) => topScore(values).digit);
}

/**
 * Run the printed-digit model on greyscale digit images.
 * Same preprocessing as the original fillInPrediction path: bilinear 20×20, then mean/std.
 * Confidence is the winning softmax output. The network has no blank class.
 */
export async function predictDigits(images: Image[]) {
  if (images.length === 0) return [];
  const model = await loadModel();
  const logits = tf.tidy(() => {
    const batched = images.map((image) => {
      const img = tf.browser
        .fromPixels(image.toImageData(), 1)
        .resizeBilinear([IMAGE_SIZE, IMAGE_SIZE])
        .toFloat();
      const mean = img.mean();
      const std = tf.moments(img).variance.sqrt();
      const normalized = img.sub(mean).div(std);
      return normalized.reshape([1, IMAGE_SIZE, IMAGE_SIZE, 1]);
    });
    const input = tf.concat(batched);
    return model.predict(input, {
      batchSize: images.length,
    }) as tf.Tensor;
  });
  try {
    const rows = (await logits.array()) as number[][];
    return rows.map((values) => topScore(values));
  } finally {
    logits.dispose();
  }
}

/**
 * Apply our neural network to the extracted images
 * @param boxes A set of puzzle boxes containing images
 */
export default async function fillInPrediction(boxes: PuzzleBox[]) {
  const predicted = await predictDigits(boxes.map((box) => box.numberImage));
  predicted.forEach((item, index) => {
    boxes[index].contents = item.digit;
  });
}
