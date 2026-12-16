// Usage: node --test token-weights.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MODEL_WEIGHTS, TOKEN_WEIGHTS, modelWeight } from './token-weights.mjs'

test('modelWeight gives the weight of each known model by substring', () => {
  assert.equal(modelWeight('claude-fable-5-2'), 5)
  assert.equal(modelWeight('claude-opus-5-5'), 1.4)
  assert.equal(modelWeight('claude-sonnet-5-5'), 1)
  assert.equal(modelWeight('claude-haiku-4-5'), 0.05)
})

test('modelWeight gives 1 to an unknown model', () => {
  assert.equal(modelWeight('claude-unknown-1'), 1)
})

test('MODEL_WEIGHTS has the key fable', () => {
  assert.equal(MODEL_WEIGHTS.fable, 5)
})

test('TOKEN_WEIGHTS has the weight of each token type', () => {
  assert.deepEqual(TOKEN_WEIGHTS, { input: 1, cacheWrite: 1.4, cacheRead: 0.02, output: 5 })
})
