import test from 'node:test'
import assert from 'node:assert/strict'
import { suggest, study } from './suggestions.mjs'

const ranks = [[3, 5, 1], [2, 4, 6]]
const solver = (...valid) => grid => ({
  status: valid.includes(grid.join('')) ? 'multiple_solutions' : 'no_solution'
})

test('only a unique viable edit on an inconsistent board qualifies', () => {
  assert.deepEqual(suggest(ranks, solver('12')), {i:0, digit:1})
  assert.equal(suggest(ranks, solver('12'), 1), null)
  assert.equal(suggest(ranks, solver('12', '34')), null)
  assert.equal(suggest(ranks, solver('32', '34')), null)
  assert.equal(suggest(ranks, solver('54')), null)
})

test('a genuine writing mistake counts against precision even on perfect OCR', () => {
  const run = study(solver('34'))
  run.measure(ranks, [['printed', 3], ['handwritten', 2]], 2)
  run.measure(ranks, [['printed', 3], ['handwritten', 4]], 2)
  assert.deepEqual(run.counts, {boards:2, withErrors:1, singleError:1, suggested:2,
    correct:1, wrong:1, fixedBoard:1, wrongOnPerfect:1})
})
