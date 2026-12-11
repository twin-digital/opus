// Usage: node --test token-weights.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MODEL_WEIGHTS, modelWeight } from './token-weights.mjs'

test('modelWeight gives the weight of each known model by substring', () => {
  assert.equal(modelWeight('claude-fable-5-2'), 8.5)
  assert.equal(modelWeight('claude-opus-5-5'), 5)
  assert.equal(modelWeight('claude-sonnet-5-5'), 1)
  assert.equal(modelWeight('claude-haiku-4-5'), 1 / 3)
})

test('modelWeight gives 1 to an unknown model', () => {
  assert.equal(modelWeight('claude-unknown-1'), 1)
})

test('MODEL_WEIGHTS has the key fable', () => {
  assert.equal(MODEL_WEIGHTS.fable, 8.5)
})
