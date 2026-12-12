// Usage: node --test retrospective.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const flow = join(dirname(fileURLToPath(import.meta.url)), '..', 'flow')
const lines = readFileSync(join(flow, 'retrospective.md'), 'utf8').split('\n')
const step = (n) => {
  const line = lines.find((l) => l.startsWith(`${n}. `))
  assert.ok(line, `no step ${n}`)
  return line
}
const scripts = readFileSync(join(flow, 'scripts.md'), 'utf8').split('\n')
const item = (name) => {
  const line = scripts.find((l) => l.startsWith(`  - \`${name}`))
  assert.ok(line, `no item ${name}`)
  return line
}

test('step 1 rotates the pool, then reviews it', () => {
  const one = step(1)
  const rotate = one.indexOf('lead-fault.mjs rotate')
  const review = one.indexOf('lead-fault-review.mjs <pool file>')
  assert.ok(rotate !== -1, 'no rotate')
  assert.ok(review > rotate, 'review is not after rotate')
})

test('step 1 names the no-pool and the failed-review facts', () => {
  const one = step(1)
  assert.ok(one.includes('no pool file'))
  assert.ok(one.includes('review failed'))
})

test('step 2 finds the cause of each real lead fault', () => {
  assert.ok(step(2).includes('real lead fault'))
})

test('step 7 puts the lead fault heading in the comment', () => {
  assert.ok(step(7).includes('## Lead faults'))
})

test('the script items name the retrospective', () => {
  assert.ok(item('lead-fault.mjs add|rotate').includes('retrospective'))
  assert.ok(item('lead-fault-review.mjs').includes('retrospective'))
})
