// S9: v1 (81 uniform crops -> digitsV2) vs component detector + centre-in-cell.
// Gate A uses the keypoints as-is. The jittered comparison expands each corner
// away from the quad centroid by U(0, 0.08) * mean side, then adds U(-0.02, 0.02)
// * mean side on x and on y. One LCG stream, seed 19, images in metadata order.
//
// The previous harness replaced oracle.mjs's canvas mock and packed RGBA crops
// as if each byte were a pixel. greyFromBitmap reads the green channel, and
// each crop is RGBA with R=G=B, so the grid is rebuilt from channel 0.
import { build } from '../app/node_modules/esbuild/lib/main.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { oracle, digitsV2 } from './oracle.mjs'

const tf = createRequire(import.meta.url).resolve('../app/node_modules/@tensorflow/tfjs')
const bundle = await build({
  stdin: { contents: `export { digitDetector } from './ocr/digitDetector'`, resolveDir: 'app/src' },
  define: { 'import.meta.env.BASE_URL': '"/Sudoku/"' },
  external: ['@tensorflow/tfjs'],
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
  plugins: [{ name: 'tf', setup(b) { b.onResolve({ filter: /^@tensorflow\/tfjs$/ }, () => ({ path: pathToFileURL(tf).href, external: true })) } }],
})
const { digitDetector } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const root = '.scratch/lexski/'
const keys = ['topLeft', 'bottomLeft', 'bottomRight', 'topRight']
// Same two val label fixes as eval/s7.py. Test has none.
const corrections = {
  val: {
    'images\\5kkwnia2v9yc1.webp': 'screenshot',
    'images\\oj7aa5ao7nxc1.webp': 'screenshot',
  },
}

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function loadRows(split) {
  const rows = readFileSync(root + 'data/' + split + '/metadata.jsonl', 'utf8').trim().split('\n').map(JSON.parse)
  const labels = JSON.parse(readFileSync(root + 'kind_labels.json', 'utf8'))[split]
  Object.assign(labels, corrections[split] ?? {})
  return rows.map(row => ({ row, kind: labels[row.file_name] ?? 'photo' }))
}

function truthOf(row) {
  // Notes (s = 0 with any candidate) score as blank, matching S8's maximum(y, 0).
  return row.cells.flat().map(([s, ...d]) => s ? d.indexOf(1) + 1 : 0)
}

function bitmapOf(split, i) {
  const raw = readFileSync(root + split + i + '.rgba')
  return { width: raw.readUInt32LE(0), height: raw.readUInt32LE(4), data: raw.subarray(8) }
}

function baseCorners(row) {
  return Object.fromEntries(keys.map((k, j) => [k, { x: row.keypoints[j * 2], y: row.keypoints[j * 2 + 1] }]))
}

function meanSide(points) {
  let sum = 0
  for (let i = 0; i < 4; i++) {
    const a = points[i], b = points[(i + 1) % 4]
    sum += Math.hypot(a.x - b.x, a.y - b.y)
  }
  return sum / 4
}

// rand is null for gate A (margin 0, jitter 0).
function jitterCorners(row, rand) {
  const points = keys.map((_, j) => ({ x: row.keypoints[j * 2], y: row.keypoints[j * 2 + 1] }))
  if (!rand) return baseCorners(row)
  const side = meanSide(points)
  const margin = rand() * 0.08 * side
  const cx = points.reduce((a, p) => a + p.x, 0) / 4
  const cy = points.reduce((a, p) => a + p.y, 0) / 4
  return Object.fromEntries(keys.map((k, j) => {
    const q = points[j]
    const dx = q.x - cx, dy = q.y - cy
    const n = Math.hypot(dx, dy) || 1
    return [k, {
      x: q.x + dx / n * margin + (rand() - 0.5) * 0.04 * side,
      y: q.y + dy / n * margin + (rand() - 0.5) * 0.04 * side,
    }]
  }))
}

function gridFromCrops(crops) {
  const data = new Uint8Array(900 * 900)
  crops.forEach((crop, i) => {
    const x0 = (i % 9) * 100
    const y0 = Math.floor(i / 9) * 100
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) data[(y0 + y) * 900 + x0 + x] = crop.data[(y * 100 + x) * 4]
    }
  })
  return { width: 900, height: 900, data }
}

function place(detections) {
  const placed = Array(81).fill(0)
  let conflicts = 0
  for (const d of detections) {
    if (d.size !== 'main') continue
    const col = Math.floor((d.box.x + d.box.w / 2) / 100)
    const row = Math.floor((d.box.y + d.box.h / 2) / 100)
    if (row < 0 || row > 8 || col < 0 || col > 8) continue
    const i = row * 9 + col
    if (placed[i]) conflicts++
    placed[i] = d.digit
  }
  return { placed, conflicts }
}

function emptyBoards() {
  return { '0': 0, '1': 0, '2+': 0 }
}

function emptyPath() {
  return {
    all: { cells: 0 }, photo: { cells: 0 }, screenshot: { cells: 0 },
  }
}

function addBoard(boards, kind, wrong) {
  const bucket = wrong === 0 ? '0' : wrong === 1 ? '1' : '2+'
  boards.all[bucket]++
  boards[kind][bucket]++
}

async function recognizePair(split, i, row, rand, withDetector) {
  const crops = oracle(bitmapOf(split, i), jitterCorners(row, rand))
  if (crops.length !== 81 || crops[0].width !== 100 || crops[0].data.length !== 40000) {
    throw new Error('unexpected crop shape on ' + split + ' ' + i)
  }
  const truth = truthOf(row)
  const v1 = (await digitsV2.recognize(crops)).map(x => x.digit)
  let detector = null
  let detections = null
  if (withDetector) {
    detections = await digitDetector.detect(gridFromCrops(crops), 100)
    detector = place(detections).placed
  }
  return { truth, v1, detector, detections }
}

function wrongCount(truth, pred) {
  let n = 0
  for (let i = 0; i < 81; i++) if (truth[i] !== pred[i]) n++
  return n
}

await digitDetector.load()
await digitsV2.load()

const [mode, arg] = process.argv.slice(2)

if (mode === 'probe') {
  const split = arg || 'test'
  const { row, kind } = loadRows(split)[0]
  const { truth, v1, detections, detector } = await recognizePair(split, 0, row, null, true)
  const sizes = { main: 0, small: 0, unsure: 0 }
  for (const d of detections) sizes[d.size]++
  console.log(JSON.stringify({
    split, index: 0, file: row.file_name, kind,
    v1Wrong: wrongCount(truth, v1),
    detections: detections.length, sizes,
    detectorWrong: wrongCount(truth, detector),
    truth: truth.join(''),
    v1: v1.join(''),
    detector: detector.join(''),
  }))
} else if (mode === 'gateA') {
  const rows = loadRows('test')
  const cells = { all: 0, photo: 0, screenshot: 0 }
  const boards = { all: emptyBoards(), photo: emptyBoards(), screenshot: emptyBoards() }
  for (let i = 0; i < rows.length; i++) {
    const { row, kind } = rows[i]
    const { truth, v1 } = await recognizePair('test', i, row, null, false)
    const wrong = wrongCount(truth, v1)
    cells.all += wrong
    cells[kind] += wrong
    addBoard(boards, kind, wrong)
    if (i % 25 === 24) console.error('gateA', i + 1, 'errors', cells.all)
  }
  const out = { split: 'test', margin: 0, jitter: 0, images: rows.length, cells, boards }
  writeFileSync('eval/s9_gateA.json', JSON.stringify(out) + '\n')
  console.log(JSON.stringify(out))
} else if (mode === 'gateB') {
  const rows = loadRows('val')
  const picked = [0, 1, 2, 3, 4]
  const images = []
  for (const i of picked) {
    const { row, kind } = rows[i]
    const { truth, detections, detector } = await recognizePair('val', i, row, null, true)
    const sizes = { main: 0, small: 0, unsure: 0 }
    let mainRight = 0, mainWrong = 0
    for (const d of detections) {
      sizes[d.size]++
      if (d.size !== 'main') continue
      const col = Math.floor((d.box.x + d.box.w / 2) / 100)
      const r = Math.floor((d.box.y + d.box.h / 2) / 100)
      if (r < 0 || r > 8 || col < 0 || col > 8) { mainWrong++; continue }
      if (truth[r * 9 + col] === d.digit) mainRight++
      else mainWrong++
    }
    images.push({
      index: i, file: row.file_name, kind,
      detections: detections.length, sizes, mainRight, mainWrong,
      cellErrors: wrongCount(truth, detector),
      truth: truth.join(''),
      placed: detector.join(''),
    })
    console.error('gateB', i, 'detections', detections.length)
  }
  const out = { split: 'val', margin: 0, jitter: 0, images }
  writeFileSync('eval/s9_gateB.json', JSON.stringify(out, null, 2) + '\n')
  console.log(JSON.stringify(out, null, 2))
} else if (mode === 'compare') {
  const split = arg
  if (split !== 'val' && split !== 'test') throw new Error('compare needs val or test')
  const rows = loadRows(split)
  const rand = rng(19)
  const out = {
    split, seed: 19, margin: 'U(0, 0.08)*side', jitter: 'U(-0.02, 0.02)*side', images: rows.length,
    cells: { detector: emptyPath(), v1: emptyPath() },
    boards: {
      detector: { all: emptyBoards(), photo: emptyBoards(), screenshot: emptyBoards() },
      v1: { all: emptyBoards(), photo: emptyBoards(), screenshot: emptyBoards() },
    },
    mainConflicts: 0,
  }
  for (let i = 0; i < rows.length; i++) {
    const { row, kind } = rows[i]
    const got = await recognizePair(split, i, row, rand, true)
    out.mainConflicts += place(got.detections).conflicts
    for (const name of ['detector', 'v1']) {
      const pred = name === 'v1' ? got.v1 : got.detector
      const wrong = wrongCount(got.truth, pred)
      out.cells[name].all.cells += wrong
      out.cells[name][kind].cells += wrong
      addBoard(out.boards[name], kind, wrong)
    }
    if (i % 25 === 24) console.error(split, i + 1, 'v1', out.cells.v1.all.cells, 'det', out.cells.detector.all.cells)
  }
  writeFileSync('eval/s9_' + split + '.json', JSON.stringify(out) + '\n')
  console.log(JSON.stringify(out))
} else {
  throw new Error('usage: node eval/s9.mjs probe|gateA|gateB|compare <val|test>')
}
