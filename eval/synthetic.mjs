// SYNTHETIC only. Pillow handles JPEG decoding. Shim just the browser pixel transport.
import { build } from '../app/node_modules/esbuild/lib/main.js'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const tf = createRequire(import.meta.url).resolve('../app/node_modules/@tensorflow/tfjs')
const bundle = await build({
  stdin: { contents: `export * from './recognition/photoPipeline'
                      export * from './ocr/digitsV2'`, resolveDir: 'app/src' },
  external: ['./upstreamRecognizer'], platform: 'node', format: 'esm', bundle: true, write: false,
  define: { 'import.meta.env.BASE_URL': '"/Sudoku/"' },
  plugins: [{ name: 'tfjs', setup(b) {
    b.onResolve({filter: /^@tensorflow\/tfjs$/}, () => ({path: pathToFileURL(tf).href, external:true}))
  }}]
})
const { digitsV2, readPuzzlePhoto, GridNotFoundError } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

globalThis.fetch = async input => {
  const path = input.url ?? input
  assert.match(path, /^\/Sudoku\/models\/digits-v2\/(model\.json|weights\.bin)$/)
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

const scores = {}
function score(mode, labels, cells) {
  assert.equal(cells.length, 81)
  const groups = scores[mode] ??= {}
  labels.forEach(([kind, truth], i) => {
    const matrix = groups[kind] ??= Array.from({length:10}, () => Array(10).fill(0))
    matrix[truth][cells[i].digit]++
  })
}

const seed = Number(process.argv[2] ?? 83)
const tolerance = Number(process.env.CORNER_PX ?? 25)
let total = 0, returned = 0, aligned = 0
async function evaluate([labels, expected], pixels) {
  total++
  let result
  try {
    result = await readPuzzlePhoto(pixels, {recognizer: digitsV2})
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
console.log('Rows true, columns predicted 0–9. All returned grids.')
for (const [mode, groups] of Object.entries(scores)) {
  for (const [kind, matrix] of Object.entries(groups)) {
    const n = matrix.flat().reduce((a,b) => a+b)
    const hits = matrix.reduce((a,row,i) => a+row[i],0)
    console.log(mode, kind, hits+'/'+n, (100*hits/n).toFixed(2)+'%')
    for (const row of matrix) console.log(row.join(' '))
  }
}
