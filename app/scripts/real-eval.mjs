/**
 * End-to-end cell errors for the still-image app path.
 * readPuzzlePhoto (app/src/recognition) plus digits-v2. Does not edit app/src/ocr or eval.
 *
 * Truth matches the G8 metric: a solved cell is its digit, an unsolved cell is blank.
 *
 * Usage, from app/:
 *   npm run eval:real -- <train|val|test> [out.json]
 *   REAL_DATA=../.scratch/lexski npm run eval:real -- val
 *
 * REAL_DATA defaults to ../.scratch/lexski relative to the app directory.
 * Photo and screenshot labels come from <REAL_DATA>/kind_labels.json when that file exists.
 * LIMIT, if set, scores only the first N rows (debug). Reported runs leave it unset.
 */
import { build } from "../node_modules/esbuild/lib/main.js";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(appDir, "..");
const [split, outPath] = process.argv.slice(2);
assert(["train", "val", "test"].includes(split), "split must be train, val, or test");

const dataArg = process.env.REAL_DATA ?? "../.scratch/lexski";
const dataRoot = path.resolve(appDir, dataArg);
const limit = process.env.LIMIT ? Number(process.env.LIMIT) : 0;
assert(!limit || Number.isInteger(limit), "LIMIT must be an integer");

const confidenceSrc = readFileSync(path.join(appDir, "src/review/confidence.ts"), "utf8");
const thresholdMatch = confidenceSrc.match(/export const LOW_CONFIDENCE_THRESHOLD = ([0-9.]+);/);
assert(thresholdMatch, "LOW_CONFIDENCE_THRESHOLD not found");
const threshold = Number(thresholdMatch[1]);

const tfEntry = createRequire(import.meta.url).resolve("@tensorflow/tfjs");
const bundle = await build({
  stdin: {
    contents: `export { readPuzzlePhoto, GridNotFoundError } from "./recognition/photoPipeline";\nexport { takeLastCellCut } from "./recognition/cellAlign";\n`,
    resolveDir: path.join(appDir, "src"),
  },
  platform: "node",
  format: "esm",
  bundle: true,
  write: false,
  external: ["@tensorflow/tfjs"],
  define: { "import.meta.env.BASE_URL": '"/Sudoku/"' },
  plugins: [
    {
      name: "base-and-tf",
      setup(b) {
        b.onResolve({ filter: /^@tensorflow\/tfjs$/ }, () => ({
          path: pathToFileURL(tfEntry).href,
          external: true,
        }));
        b.onResolve({ filter: /^@tensorflow\/tfjs-backend-wasm/ }, () => ({
          path: "wasm-stub",
          namespace: "stub-asset",
        }));
        b.onResolve({ filter: /\.wasm(\?url)?$/ }, () => ({
          path: "wasm-file",
          namespace: "stub-asset",
        }));
        b.onLoad({ filter: /.*/, namespace: "stub-asset" }, () => ({
          contents: "export function setWasmPaths(){}\nexport default ''\n",
          loader: "js",
        }));
        b.onLoad({ filter: /digitsV2\.ts$/ }, (args) => {
          const contents = readFileSync(args.path, "utf8").replaceAll(
            "import.meta.env?.BASE_URL",
            '"/Sudoku/"'
          );
          return { contents, loader: "ts" };
        });
      },
    },
  ],
});
const { readPuzzlePhoto, GridNotFoundError, takeLastCellCut } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

const alignLog = process.env.ALIGN_LOG ? path.resolve(process.env.ALIGN_LOG) : "";
if (alignLog) writeFileSync(alignLog, "");

const modelRoot = path.join(appDir, "public");
globalThis.fetch = async (input) => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const pathname = raw.startsWith("http") ? new URL(raw).pathname : raw;
  assert.match(pathname, /^\/Sudoku\/models\/digits-v2\/(model\.json|kind\.bin|weights\.bin)$/);
  return new Response(readFileSync(path.join(modelRoot, pathname.slice("/Sudoku/".length))));
};
globalThis.ImageData = class {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
};
globalThis.createImageBitmap = async (bitmap) => ({ ...bitmap, close() {} });
globalThis.document = {
  createElement() {
    const context = {
      bitmap: null,
      drawImage(bitmap) {
        this.bitmap = bitmap;
      },
      getImageData() {
        return this.bitmap;
      },
    };
    return { getContext: () => context };
  },
};

const metaPath = path.join(dataRoot, "data", split, "metadata.jsonl");
const rows = readFileSync(metaPath, "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
if (limit) rows.splice(limit);

let kinds = {};
const kindPath = path.join(dataRoot, "kind_labels.json");
if (existsSync(kindPath)) {
  const table = JSON.parse(readFileSync(kindPath, "utf8"));
  kinds = table[split] ?? {};
}

function truthDigit(cell) {
  const [solved, ...digits] = cell;
  if (solved) return digits.indexOf(1) + 1;
  return 0;
}

function emptyBucket() {
  return {
    n: 0,
    notFound: 0,
    cellErrors: 0,
    cells: 0,
    boards0: 0,
    boards1: 0,
    boards2plus: 0,
    flagged: 0,
    flaggedErrors: 0,
  };
}

const summary = {
  split,
  dataset: path.relative(repoRoot, dataRoot) || dataRoot,
  truth: "solved digit, unsolved blank",
  path: "readPuzzlePhoto + digits-v2",
  threshold,
  n: rows.length,
  all: emptyBucket(),
  byKind: {},
};
for (const row of rows) {
  const kind = kinds[row.file_name] ?? "unlabelled";
  if (!summary.byKind[kind]) summary.byKind[kind] = emptyBucket();
}

class ByteReader {
  constructor(stream) {
    this.stream = stream;
    this.chunks = [];
    this.length = 0;
    this.ended = false;
    this.wait = null;
    stream.on("data", (chunk) => {
      this.chunks.push(chunk);
      this.length += chunk.length;
      this.wake();
    });
    stream.on("end", () => {
      this.ended = true;
      this.wake();
    });
    stream.on("error", (error) => {
      this.ended = true;
      this.error = error;
      this.wake();
    });
  }

  wake() {
    const wait = this.wait;
    this.wait = null;
    if (wait) wait();
  }

  async take(n) {
    while (this.length < n) {
      if (this.error) throw this.error;
      if (this.ended) return null;
      await new Promise((resolve) => {
        if (this.length >= n || this.ended || this.error) {
          resolve();
          return;
        }
        this.wait = resolve;
      });
    }
    const out = Buffer.alloc(n);
    let filled = 0;
    while (filled < n) {
      const chunk = this.chunks[0];
      const need = n - filled;
      if (chunk.length <= need) {
        out.set(chunk, filled);
        filled += chunk.length;
        this.chunks.shift();
      } else {
        out.set(chunk.subarray(0, need), filled);
        this.chunks[0] = chunk.subarray(need);
        filled += need;
      }
    }
    this.length -= n;
    return out;
  }
}

const python = existsSync(path.join(repoRoot, "tensorflow/.venv/bin/python"))
  ? path.join(repoRoot, "tensorflow/.venv/bin/python")
  : "python3";
const decoder = path.join(appDir, "scripts/decode_rgba.py");
const py = spawn(python, ["-B", decoder, dataRoot, split, ...(limit ? [String(limit)] : [])], {
  stdio: ["ignore", "pipe", "inherit"],
});
const reader = new ByteReader(py.stdout);
const exitPromise = new Promise((resolve, reject) => {
  py.on("error", reject);
  py.on("close", resolve);
});

for (let i = 0; i < rows.length; i++) {
  const header = await reader.take(8);
  if (!header) throw new Error(`short header at ${i}`);
  const width = header.readUInt32LE(0);
  const height = header.readUInt32LE(4);
  const pixels = await reader.take(width * height * 4);
  if (!pixels) throw new Error(`short pixels at ${i}`);
  const row = rows[i];
  const kind = kinds[row.file_name] ?? "unlabelled";
  const truth = row.cells.flat().map(truthDigit);
  assert.equal(truth.length, 81);
  const bitmap = {
    width,
    height,
    data: new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length),
  };
  const buckets = [summary.all, summary.byKind[kind]];
  for (const bucket of buckets) bucket.n++;
  let read;
  try {
    read = await readPuzzlePhoto(bitmap);
  } catch (error) {
    if (!(error instanceof GridNotFoundError)) throw error;
    for (const bucket of buckets) bucket.notFound++;
    if (alignLog) {
      appendFileSync(alignLog, JSON.stringify({ file: row.file_name, kind, errors: null, mode: "not-found" }) + "\n");
    }
    continue;
  }
  let errors = 0;
  read.cells.forEach((cell, index) => {
    const wrong = cell.digit !== truth[index];
    if (wrong) errors++;
    const flagged = !(typeof cell.confidence === "number" && cell.confidence >= threshold);
    if (flagged) {
      for (const bucket of buckets) {
        bucket.flagged++;
        if (wrong) bucket.flaggedErrors++;
      }
    }
  });
  for (const bucket of buckets) {
    bucket.cellErrors += errors;
    bucket.cells += 81;
    if (errors === 0) bucket.boards0++;
    else if (errors === 1) bucket.boards1++;
    else bucket.boards2plus++;
  }
  if (alignLog) {
    const cut = takeLastCellCut();
    appendFileSync(
      alignLog,
      JSON.stringify({
        file: row.file_name,
        kind,
        errors,
        mode: cut.mode,
        maxDev: Math.round(cut.maxDev * 10) / 10,
        fittedScore: Math.round(cut.fittedScore),
        uniformScore: Math.round(cut.uniformScore),
        gain: Math.round(cut.fittedScore - cut.uniformScore),
      }) + "\n"
    );
  }
  if ((i + 1) % 20 === 0 || i + 1 === rows.length) {
    process.stderr.write(`\r${split} ${i + 1}/${rows.length}`);
  }
}
process.stderr.write("\n");
const trailing = await reader.take(1);
if (trailing) throw new Error(`trailing bytes ${trailing.length + reader.length}`);
const exitCode = await exitPromise;
if (exitCode !== 0) throw new Error(`decoder exited ${exitCode}`);

const text = JSON.stringify(summary, null, 2);
if (outPath) writeFileSync(path.resolve(outPath), text + "\n");
console.log(text);
