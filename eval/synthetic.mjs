// SYNTHETIC only. Pillow handles JPEG decoding. Shim just the browser pixel transport.
import { study } from './suggestions.mjs'
import { build } from '../app/node_modules/esbuild/lib/main.js'
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const tf = createRequire(import.meta.url).resolve('../app/node_modules/@tensorflow/tfjs')
const bundle = await build({
  stdin: { contents: `export * from './recognition/photoPipeline'
                      export * from './ocr/digitsV2'
                      export { solve } from './sudoku/solve'`, resolveDir: 'app/src' },
  external: ['./upstreamRecognizer'], platform: 'node', format: 'esm', bundle: true, write: false,
  define: { 'import.meta.env.BASE_URL': '"/Sudoku/"' },
  plugins: [{ name: 'tfjs', setup(b) {
    b.onResolve({filter: /^@tensorflow\/tfjs$/}, () => ({path: pathToFileURL(tf).href, external:true}))
  }}]
})
const { solve, preprocess, digitsV2, readPuzzlePhoto, GridNotFoundError } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

globalThis.fetch = async input => {
  const path = input.url ?? input
  assert.match(path, /^\/Sudoku\/models\/digits-v2\/(model\.json|kind\.bin|weights\.bin)$/)
  return new Response(readFileSync('app/public' + path.slice('/Sudoku'.length)))
}
globalThis.ImageData = class {
  constructor(width, height) {
    this.width = width
    this.height = height
    this.data = new Uint8ClampedArray(width * height * 4)
  }
}
globalThis.createImageBitmap = async data => ({data, width:1200, height:1200, close() {}})
globalThis.document = {createElement: () => ({
  getContext: () => ({
    drawImage(bitmap) { this.bitmap = bitmap },
    getImageData() { return this.bitmap }
  })
})}

const training = process.env.TRAIN_CROPS === '1'
const dataset = 'tensorflow/downloads/pipeline.bin'
if (training) writeFileSync(dataset, '')
const collector = {
  async load() {},
  async recognize(crops) { return crops.map(preprocess) }
}
const studies = [study(solve), study(solve)]
let model
async function research(crops, cells, labels) {
  // Recompute all scores without changing the production recognizer contract.
  const tfjs = createRequire(import.meta.url)(tf)
  model ??= await tfjs.loadLayersModel('/Sudoku/models/digits-v2/model.json')
  const ranks = tfjs.tidy(() => {
    const data = Float32Array.from(crops.flatMap(c => Array.from(preprocess(c))))
    return model.predict(tfjs.tensor4d(data, [81,20,20,1])).arraySync()
      .map(row => Object.keys(row).map(Number).sort((a,b) => row[b]-row[a]))
  })
  assert.deepEqual(ranks.map(row => row[0]), cells.map(c => c.digit))
  studies.forEach((s,i) => s.measure(ranks, labels, i+1))
}
const scores = {}
const puzzles = [0, 0, 0]
const styles = {}
const curve = [.5,.6,.7,.8,.9,.95,.98,.99,.995,.999].map(threshold =>
  ({threshold, flagged:0, caught:0}))
let errors = 0
function score(mode, labels, cells) {
  assert.equal(cells.length, 81)
  const groups = scores[mode] ??= {}
  let misses = 0
  labels.forEach(([kind, truth], i) => {
    const matrix = groups[kind] ??= Array.from({length:10}, () => Array(10).fill(0))
    const cell = cells[i]
    matrix[truth][cell.digit]++
    const wrong = truth !== cell.digit
    if (wrong) misses++
    const counts = styles[kind] ??= {printed:0, handwritten:0, unknown:0}
    counts[cell.kind]++
    for (const row of curve) {
      if (cell.confidence < row.threshold) {
        row.flagged++
        if (wrong) row.caught++
      }
    }
  })
  errors += misses
  puzzles[Math.min(misses, 2)]++
}

const seed = Number(process.argv[2] ?? 83)
const tolerance = Number(process.env.CORNER_PX ?? 25)
let total = 0, returned = 0, aligned = 0
async function evaluate([labels, expected], pixels) {
  total++
  let result
  try {
    result = await readPuzzlePhoto(pixels, {recognizer: training ? collector : digitsV2})
  } catch (err) {
    if (err instanceof GridNotFoundError) return
    throw err
  }
  returned++
  const {cells, corners} = result
  if (['topLeft','topRight','bottomRight','bottomLeft'].every((key,i) => {
    const {x,y} = corners[key]
    return Math.hypot(x-expected[i][0], y-expected[i][1]) <= tolerance
  })) aligned++
  if (training) {
    const data = Buffer.alloc(401 * 81)
    cells.forEach((tensor, i) => {
      data[i*401] = labels[i][1]
      data.set(tensor.map(x => Math.round(255*(1-x))), i*401+1)
    })
    appendFileSync(dataset, data)
    return
  }
  if (process.env.STUDY) await research(result.crops, cells, labels)
  score('pipeline', labels, cells)
}

const generator = spawn('tensorflow/.venv/bin/python', ['-B','eval/synthetic.py', String(seed)], {
  stdio: ['ignore','pipe','inherit']
})
const exit = once(generator, 'close')
let pending = Buffer.alloc(0)
for await (const chunk of generator.stdout) {
  pending = Buffer.concat([pending, chunk])
  while (pending.length >= 4) {
    const start = 4 + pending.readUInt32BE()
    const end = start + 1200*1200*4
    if (pending.length < end) break
    await evaluate(JSON.parse(pending.subarray(4,start)), pending.subarray(start,end))
    pending = pending.subarray(end)
  }
}
assert.equal((await exit)[0], 0)
assert.equal(pending.length, 0)
assert.ok(total && returned)
console.log('SYNTHETIC', {total, returned, aligned, tolerance, seed})
if (training) {
  assert.equal(returned, 828)
  console.log('Saved crops:', returned * 81)
} else {
  console.log('Rows true, columns predicted 0–9. All returned grids.')
  for (const [mode, groups] of Object.entries(scores)) {
    for (const [kind, matrix] of Object.entries(groups)) {
      const n = matrix.flat().reduce((a,b) => a+b)
      const hits = matrix.reduce((a,row,i) => a+row[i],0)
      console.log(mode, kind, hits+'/'+n, (100*hits/n).toFixed(2)+'%')
      for (const row of matrix) console.log(row.join(' '))
    }
  }

  console.log({styles, puzzles, errors, cells: returned * 81, curve})

  if (process.env.STUDY) console.log('Research', JSON.stringify(studies.map(s => s.counts)))
}
