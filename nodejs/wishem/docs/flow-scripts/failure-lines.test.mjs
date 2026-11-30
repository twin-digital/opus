// Usage: node --test failure-lines.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { failureLines, isFailedJob, summaryLines } from './failure-lines.mjs'

test('summaryLines keeps plain vitest lines', () => {
  assert.deepEqual(summaryLines('      Test Files  5 passed (5)\n      Tests  68 passed (68)\nnoise'), [
    'Test Files  5 passed (5)',
    'Tests  68 passed (68)',
  ])
})
test('summaryLines strips the turbo prefix', () => {
  const text =
    '@thrashplay/wishem-clock:test:  Tests  68 passed (68)\nclock:test: Test Files 5\n Tasks:    3 successful'
  assert.deepEqual(summaryLines(text), ['Tests  68 passed (68)', 'Test Files 5', 'Tasks:    3 successful'])
})
test('summaryLines strips ANSI codes', () => {
  assert.deepEqual(summaryLines('x:test: \u001B[2m     Tests \u001B[22m \u001B[32m3 passed\u001B[39m'), [
    'Tests  3 passed',
  ])
})
test('summaryLines keeps node:test lines', () => {
  assert.deepEqual(summaryLines('# pass 3\n# fail 0\nℹ pass 4\nℹ fail 1\n# passing'), [
    '# pass 3',
    '# fail 0',
    'ℹ pass 4',
    'ℹ fail 1',
  ])
})
test('isFailedJob', () => {
  const job = (status, conclusion) => ({ status, conclusion })
  for (const bad of ['failure', 'timed_out', 'cancelled']) assert.equal(isFailedJob(job('completed', bad)), true)
  for (const ok of ['success', 'skipped', 'neutral']) assert.equal(isFailedJob(job('completed', ok)), false)
  assert.equal(isFailedJob(job('in_progress', '')), false)
})

const one = (line) => failureLines(line).length

test('matches FAIL', () => assert.equal(one(' FAIL  src/a.test.ts > a'), 1))
test('matches ×', () => assert.equal(one(' × b fails'), 1))
test('matches AssertionError', () => assert.equal(one('AssertionError: expected 1 to be 2'), 1))
test('matches Test timed out', () => assert.equal(one('Error: Test timed out in 5000ms.'), 1))
test('matches ✖', () => assert.equal(one('✖ node test failed'), 1))
test('matches ##[error]', () => assert.equal(one('##[error]Process completed'), 1))
test('matches exited (n)', () => assert.equal(one('command exited (1)'), 1))
test('matches ERROR', () => assert.equal(one('ERROR something broke'), 1))
test('skips other lines', () => assert.equal(one('all fine'), 0))

test('strips ANSI codes and the log timestamp', () => {
  assert.deepEqual(failureLines('2026-01-01T00:00:00.123Z \u001B[31m FAIL \u001B[0m x'), ['FAIL  x'])
})

test('strips the job and step columns of gh run view --log-failed', () => {
  assert.deepEqual(failureLines('job\tstep name\t2026-01-01T00:00:00.1Z  FAIL  a'), ['FAIL  a'])
})

test('skips pino JSON lines', () => {
  assert.deepEqual(failureLines('{"level":50,"msg":"ERROR x"}'), [])
})

test('removes duplicates and cuts to 200 characters', () => {
  assert.equal(failureLines('ERROR a\nERROR a').length, 1)
  assert.equal(failureLines(`ERROR ${'x'.repeat(300)}`)[0].length, 200)
})

test('stops at the maximum', () => {
  const text = Array.from({ length: 50 }, (_, i) => `ERROR ${i}`).join('\n')
  assert.equal(failureLines(text, 5).length, 5)
  assert.equal(failureLines(text).length, 30)
})
