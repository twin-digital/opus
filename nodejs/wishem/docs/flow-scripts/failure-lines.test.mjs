// Usage: node --test failure-lines.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { failureLines } from './failure-lines.mjs'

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
