// Standalone S3 check with Node 26 and the TFJS install from run_v2.sh.
import { registerHooks, createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import fixtures from '../app/src/ocr/parity.json' with { type: 'json' }

const require = createRequire(import.meta.url)
const url = pathToFileURL(require.resolve('../tensorflow/downloads/js/node_modules/@tensorflow/tfjs')).href
registerHooks({
  resolve(id, context, next) {
    if (id === "./cleanup") return next("./cleanup.ts", context)
    return next(id === '@tensorflow/tfjs' ? url : id, context)
  }
})
const { preprocess, digitsV2 } = await import('../app/src/ocr/digitsV2.ts')
const crops = fixtures.map(({ width, height, pixels, expected }) => {
  const crop = { width, height, data: new Uint8ClampedArray(pixels) }
  assert.deepEqual(preprocess(crop), new Float32Array(expected))
  return crop
})
console.log('Exact float32 matches:', crops.length)
const requests = []
globalThis.fetch = async input => {
  const path = new URL(input.url ?? input, 'http://localhost').pathname
  requests.push(path)
  return new Response(readFileSync('app/public' + path))
}
await Promise.all([digitsV2.load(), digitsV2.load()])
const batch = Array.from({ length: 81 }, (_, i) => crops[i % crops.length])
const singles = []
for (const crop of crops) singles.push(...await digitsV2.recognize([crop]))
for (const [name, digit] of Object.entries({ pencil: 7, touching: 7, 'thin-one': 1, specks: 0 })) {
  const i = fixtures.findIndex(f => f.name === name)
  assert.ok(i >= 0, name)
  assert.equal(singles[i].digit, digit, name)
}
console.log('Four synthetic risk cases passed')
const results = await digitsV2.recognize(batch)
assert.equal(results.length, 81)
results.forEach(({ digit, confidence, kind }, i) => {
  assert.equal(digit, singles[i % crops.length].digit)
  assert.ok(Math.abs(confidence - singles[i % crops.length].confidence) < 1e-6)
  assert.ok(confidence >= 0 && confidence <= 1)
  assert.equal(kind, 'unknown')
})
assert.deepEqual(requests, ['/models/digits-v2/model.json', '/models/digits-v2/weights.bin'])
console.log('Concurrent load and 81-cell batch passed')
