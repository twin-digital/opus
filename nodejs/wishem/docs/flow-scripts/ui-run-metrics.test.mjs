// Usage: node --test ui-run-metrics.test.mjs
// No test reads the real state folder, the transcripts, or GitHub.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dailyRates, runSeries } from './ui-run-metrics.mjs'
import { HEADER, parseRows } from './ui-sweep.mjs'

const NOW = Date.parse('2026-12-12T12:00:00Z')
const SHA = 'abc1234def5678abc1234def5678abc1234def56'

/** Makes the rows with `parseRows`. Each item is `[time, result, bug, specs]`. */
const rowsOf = (items) =>
  parseRows(
    [
      HEADER,
      ...items.map(([time, result, bug = '', specs = '']) => `${time},${SHA},${result},${bug},${specs},,5,`),
    ].join('\n'),
  )

test('a failed run with three spec files', () => {
  const runs = runSeries(rowsOf([['2026-12-12T03:00:00Z', 'fail', '2140', 'a.spec.ts;b.spec.ts;c.spec.ts']]), NOW)
  assert.deepEqual(runs, [{ time: '2026-12-12T03:00:00Z', sha: SHA, result: 'fail', bug: '2140', specs: 3 }])
})

test('the spec count has distinct non-empty files', () => {
  const [run] = runSeries(rowsOf([['2026-12-12T03:00:00Z', 'fail', '2140', 'a.spec.ts;;a.spec.ts']]), NOW)
  assert.equal(run.specs, 1)
})

test('no rows give an empty series and no days', () => {
  assert.deepEqual(runSeries([], NOW), [])
  assert.deepEqual(dailyRates([]), [])
})

test('a row 15 days old is left out, a row at exactly 14 days and a row 13 days old stay', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-11-27T12:00:00Z', 'pass'],
      ['2026-11-28T12:00:00Z', 'pass'],
      ['2026-11-29T12:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(
    runs.map((run) => run.time),
    ['2026-11-28T12:00:00Z', '2026-11-29T12:00:00Z'],
  )
})

test('a row with no valid time is left out and the series is oldest first', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-12-11T05:00:00Z', 'pass'],
      ['', 'pass'],
      ['2026-12-10T05:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(
    runs.map((run) => run.time),
    ['2026-12-10T05:00:00Z', '2026-12-11T05:00:00Z'],
  )
})

test('the days option sets the window', () => {
  const rows = rowsOf([
    ['2026-12-05T12:00:00Z', 'pass'],
    ['2026-12-11T12:00:00Z', 'pass'],
  ])
  assert.equal(runSeries(rows, NOW, 3).length, 1)
})

test('one fail and three pass runs on one day give the rate 0.25', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-12-12T01:00:00Z', 'fail', '2140', 'a.spec.ts'],
      ['2026-12-12T02:00:00Z', 'pass'],
      ['2026-12-12T03:00:00Z', 'pass'],
      ['2026-12-12T04:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(dailyRates(runs), [{ day: '2026-12-12', runs: 4, failed: 1, errors: 0, rate: 0.25 }])
})

test('only error runs give the rate null', () => {
  const runs = runSeries(rowsOf([['2026-12-12T01:00:00Z', 'error']]), NOW)
  assert.deepEqual(dailyRates(runs), [{ day: '2026-12-12', runs: 1, failed: 0, errors: 1, rate: null }])
})

test('1 fail of 3 runs gives 0.333, and error runs stay out of the rate', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-12-11T01:00:00Z', 'fail', '1', 'a.spec.ts'],
      ['2026-12-11T02:00:00Z', 'pass'],
      ['2026-12-11T03:00:00Z', 'pass'],
      ['2026-12-11T04:00:00Z', 'error'],
      ['2026-12-12T01:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(dailyRates(runs), [
    { day: '2026-12-11', runs: 4, failed: 1, errors: 1, rate: 0.333 },
    { day: '2026-12-12', runs: 1, failed: 0, errors: 0, rate: 0 },
  ])
})
