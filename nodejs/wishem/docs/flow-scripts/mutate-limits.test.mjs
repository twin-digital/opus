// Usage: node --test mutate-limits.test.mjs
// Tests of the time limits of mutate.mjs: the end of a call, the wait for a slot, and the limit of a test run.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { idOf, listLines, makeRepo, mutate, resultsOf, run } from './mutate-fixture.mjs'

test('a run is cut by --max-minutes within the time of the call, and a next call goes on', (t) => {
  const repo = makeRepo(t)
  const total = (mutate(repo, ['list', 'pkg', 'src/a.ts']), listLines(repo).length)
  const options = ['--max-minutes', '0.7', '--timeout', '5']
  const began = Date.now()
  const first = run(repo, options, { env: { SLEEP_ALL: '1500' }, timeout: 80_000 })
  assert.equal(first.status, 3, first.out)
  assert.ok(Date.now() - began <= 42_000, `${Date.now() - began} ms`)
  const done = Object.keys(resultsOf(repo)).length
  assert.ok(done > 0 && done < total, `${done} of ${total}`)
  run(repo, options, { env: { SLEEP_ALL: '1500' } })
  assert.ok(Object.keys(resultsOf(repo)).length > done)
})

test('a busy slot ends the call with exit 75 inside the time, and the limits must fit', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const busy = join(repo.base, 'busy')
  writeFileSync(busy, '2')
  const waited = run(repo, ['--only', id], { env: { FAKE_BUSY_FILE: busy } })
  assert.equal(waited.status, 0, waited.out)
  writeFileSync(busy, '999')
  const began = Date.now()
  const stuck = run(repo, ['--only', id, '--max-minutes', '0.6', '--timeout', '3'], {
    env: { FAKE_BUSY_FILE: busy },
    timeout: 60_000,
  })
  assert.equal(stuck.status, 75, 'the time guard ends the retry loop inside the call')
  assert.ok(Date.now() - began <= 36_000)
  const toolong = run(repo, ['--only', id, '--timeout', '130', '--max-minutes', '10'])
  assert.equal(toolong.status, 2)
  assert.match(toolong.out, /use at most 60/)
  const slot = run(repo, ['--only', id, '--timeout', '120', '--max-minutes', '10'], {
    env: { MUTATE_SLOT_WAIT_MS: '15000' },
  })
  assert.equal(slot.status, 2, 'the call stays below 140 s, with the wait for a slot in it')
})

test('a wait for a slot inside heavy does not count in the time of the baseline', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id, '--max-minutes', '2.3'], {
    env: { SLEEP_ALL: '7000', FAKE_HEAVY_WAIT_MS: '3000' },
    timeout: 100_000,
  })
  assert.equal(result.status, 0, result.out)
  const { limit } = resultsOf(repo)[id]
  assert.ok(limit >= 21 && limit <= 24, `the limit is three times the 7 s of the tests, not of the 3 s wait: ${limit}`)
})
