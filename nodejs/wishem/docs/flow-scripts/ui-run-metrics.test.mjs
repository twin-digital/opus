// Usage: node --test ui-run-metrics.test.mjs
// No test reads the real state folder, the transcripts, or GitHub.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bugNumbers, dailyRates, fixCosts, fixOf, runSeries } from './ui-run-metrics.mjs'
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

/** REST shape of `GET issues/<n>`. */
const issueOf = (number, created_at, extra = {}) => ({ number, created_at, state: 'open', closed_at: null, ...extra })
/** REST shape of a `cross-referenced` timeline event. */
const refOf = (number, merged_at) => ({
  event: 'cross-referenced',
  source: { issue: { number, pull_request: merged_at === undefined ? {} : { merged_at } } },
})

test('fixOf takes the pull request that merged after the bug', () => {
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [{ event: 'labeled' }, refOf(2210, '2026-12-12T13:30:00Z')])
  assert.deepEqual(bug, {
    bug: 2200,
    createdAt: '2026-12-12T10:00:00Z',
    state: 'open',
    closedAt: null,
    pr: 2210,
    mergedAt: '2026-12-12T13:30:00Z',
  })
})

test('fixOf with no cross-reference gives no pull request', () => {
  const bug = fixOf(issueOf(2201, '2026-12-12T12:00:00Z'), [{ event: 'labeled' }])
  assert.equal(bug.pr, null)
  assert.equal(bug.mergedAt, null)
})

test('fixOf leaves out a pull request that is not merged and a cross-reference of an issue', () => {
  const bug = fixOf(issueOf(2201, '2026-12-12T12:00:00Z'), [
    refOf(2211, null),
    refOf(2212),
    { event: 'cross-referenced', source: { issue: { number: 5 } } },
    { event: 'cross-referenced' },
  ])
  assert.equal(bug.pr, null)
})

test('fixOf with two merged pull requests takes the earliest', () => {
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [
    refOf(2213, '2026-12-12T15:00:00Z'),
    refOf(2212, '2026-12-12T13:00:00Z'),
  ])
  assert.equal(bug.pr, 2212)
  assert.equal(bug.mergedAt, '2026-12-12T13:00:00Z')
})

test('fixOf leaves out a merge before created_at', () => {
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [
    refOf(2209, '2026-12-12T09:00:00Z'),
    refOf(2212, '2026-12-12T13:00:00Z'),
  ])
  assert.equal(bug.pr, 2212)
  assert.equal(fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [refOf(2209, '2026-12-12T09:00:00Z')]).pr, null)
})

test('fixOf of a closed bug with no merge keeps the close time and no pull request', () => {
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z', { state: 'closed', closed_at: '2026-12-12T11:00:00Z' }), [
    { event: 'closed' },
  ])
  assert.deepEqual(bug, {
    bug: 2200,
    createdAt: '2026-12-12T10:00:00Z',
    state: 'closed',
    closedAt: '2026-12-12T11:00:00Z',
    pr: null,
    mergedAt: null,
  })
})

const fixed = fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [refOf(2210, '2026-12-12T13:30:00Z')])
const open = fixOf(issueOf(2201, '2026-12-12T12:00:00Z'), [])
const unknown = {
  bug: 2202,
  createdAt: null,
  state: 'unknown',
  closedAt: null,
  pr: null,
  mergedAt: null,
}

test('a fixed bug has 3.5 hours and its units', () => {
  const [fix] = fixCosts([fixed], [{ key: '2200', weighted: 4.1234 }], NOW)
  assert.deepEqual(fix, { ...fixed, hours: 3.5, openHours: null, units: 4.12 })
})

test('an open bug has no fix hours and the hours up to now', () => {
  const [fix] = fixCosts([open], [{ key: '2200', weighted: 9 }], NOW)
  assert.equal(fix.pr, null)
  assert.equal(fix.hours, null)
  assert.equal(fix.openHours, 0)
  assert.equal(fix.units, 0)
  const [later] = fixCosts([open], [], Date.parse('2026-12-12T15:30:00Z'))
  assert.equal(later.openHours, 3.5)
})

test('hours have one decimal', () => {
  const bug = fixOf(issueOf(1, '2026-12-12T10:00:00Z'), [refOf(2, '2026-12-12T10:20:00Z')])
  assert.equal(fixCosts([bug], [], NOW)[0].hours, 0.3)
})

test('a closed bug with no merge and a bug with no GitHub data have no hours', () => {
  const closed = fixOf(
    issueOf(2203, '2026-12-12T10:00:00Z', { state: 'closed', closed_at: '2026-12-12T11:00:00Z' }),
    [],
  )
  const fixes = fixCosts([closed, unknown], [], NOW)
  assert.deepEqual(
    fixes.map((fix) => [fix.hours, fix.openHours]),
    [
      [null, null],
      [null, null],
    ],
  )
})

test('the units come from the row of the bug number, other rows are left out', () => {
  const fixes = fixCosts(
    [fixed, open],
    [
      { key: 'other', weighted: 7 },
      { key: '2201', weighted: 1.5 },
    ],
    NOW,
  )
  assert.deepEqual(
    fixes.map((fix) => fix.units),
    [0, 1.5],
  )
})

test('the bug numbers come from fail rows with a digits-only bug cell', () => {
  const rows = rowsOf([
    ['2026-12-12T01:00:00Z', 'fail', '2201', 'a.spec.ts'],
    ['2026-12-12T02:00:00Z', 'fail', 'not-filed', 'a.spec.ts'],
    ['2026-12-12T03:00:00Z', 'fail', '', 'a.spec.ts'],
    ['2026-12-12T04:00:00Z', 'pass', '2300'],
    ['2026-12-12T05:00:00Z', 'error', '2301'],
    ['2026-12-12T06:00:00Z', 'fail', '2200', 'a.spec.ts'],
    ['2026-12-12T07:00:00Z', 'fail', '2201', 'a.spec.ts'],
  ])
  assert.deepEqual(bugNumbers(rows), [2201, 2200])
})
