// Usage: node --test main-health.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mainHealth } from './main-health.mjs'

const run = (conclusion, name = 'CI/CD') => ({ name, conclusion })
const runs = (...conclusions) => conclusions.map((conclusion) => run(conclusion))

test('3 failed runs of the last 10 are not stable', () => {
  const list = runs('failure', 'success', 'failure', 'success', 'timed_out', ...Array(7).fill('success'))
  assert.deepEqual(mainHealth(list), { stable: false, failed: 3, total: 10 })
})
test('2 failed runs of the last 10 are stable', () => {
  const list = runs('failure', 'failure', ...Array(8).fill('success'), 'failure', 'failure')
  assert.deepEqual(mainHealth(list), { stable: true, failed: 2, total: 10 })
})
test('a cancelled run, a skipped run, and a run of another workflow do not count', () => {
  const list = [
    run('cancelled'),
    run('skipped'),
    run('failure', 'Other'),
    ...runs('failure', 'failure', ...Array(8).fill('success')),
    run('failure'),
  ]
  assert.deepEqual(mainHealth(list), { stable: true, failed: 2, total: 10 })
})
test('fewer than 10 runs use the runs that exist', () => {
  assert.deepEqual(mainHealth(runs('failure', 'failure', 'failure')), { stable: false, failed: 3, total: 3 })
  assert.deepEqual(mainHealth([]), { stable: true, failed: 0, total: 0 })
})
