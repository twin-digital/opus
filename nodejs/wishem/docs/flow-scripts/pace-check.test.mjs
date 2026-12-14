// Usage: node --test pace-check.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'

const { lastSoftCaps, nextCaps, stepOf, weekBand, windowBand, STEPS } = await import('./pace-check.mjs')

const PACE = { slotDownAbove: 38, slotUpBelow: 24 }
const status = (pace, reportDue = false) => ({ pace, reportDue })
const stepsOfRow = (window) => ['ahead', 'even', 'behind', 'unknown'].map((week) => stepOf(window, week))

test('stepOf: a high window gives down, down, none, down', () => {
  assert.deepEqual(stepsOfRow('high'), ['down', 'down', 'none', 'down'])
})

test('stepOf: an on window gives down, none, up, none', () => {
  assert.deepEqual(stepsOfRow('on'), ['down', 'none', 'up', 'none'])
})

test('stepOf: a low window gives none, up, up, up', () => {
  assert.deepEqual(stepsOfRow('low'), ['none', 'up', 'up', 'up'])
})

test('STEPS holds the 12 cells that stepOf reads', () => {
  assert.deepEqual(
    Object.entries(STEPS).map(([window, row]) => [window, Object.keys(row)]),
    ['high', 'on', 'low'].map((window) => [window, ['ahead', 'even', 'behind', 'unknown']]),
  )
})

test('windowBand: a pace equal to a limit is in the middle band', () => {
  assert.deepEqual(
    [38.1, 38, 30, 24, 23.9].map((unitsPerHour) => windowBand(unitsPerHour, PACE)),
    ['high', 'on', 'on', 'on', 'low'],
  )
})

test('weekBand: a pace equal to weekBandPoints is even', () => {
  const pace = { ...PACE, weekBandPoints: 5 }
  assert.deepEqual(
    [5.1, 5, 0, -5, -5.1].map((points) => weekBand(status(points), pace)),
    ['ahead', 'even', 'even', 'even', 'behind'],
  )
})

test('weekBand: weekBandPoints is 3 by default', () => {
  assert.deepEqual(
    [3.1, 3, -3, -3.1].map((points) => weekBand(status(points), PACE)),
    ['ahead', 'even', 'even', 'behind'],
  )
})

test('weekBand: weekBandPoints 0 is not replaced by the default', () => {
  assert.equal(weekBand(status(0.1), { ...PACE, weekBandPoints: 0 }), 'ahead')
})

test('weekBand: a null pace, a due report, and a failed status are unknown', () => {
  assert.equal(weekBand(status(null), PACE), 'unknown')
  assert.equal(weekBand(status(9, true), PACE), 'unknown')
  assert.equal(weekBand(null, PACE), 'unknown')
})

test('nextCaps: each step moves each soft cap by one', () => {
  const earlier = { implementers: 3, total: 6 }
  const hard = { implementers: 5, total: 9 }
  assert.deepEqual(nextCaps(earlier, hard, 'down'), { implementers: 2, total: 5 })
  assert.deepEqual(nextCaps(earlier, hard, 'none'), { implementers: 3, total: 6 })
  assert.deepEqual(nextCaps(earlier, hard, 'up'), { implementers: 4, total: 7 })
})

test('nextCaps: up at the hard cap stays at the hard cap', () => {
  const hard = { implementers: 5, total: 9 }
  assert.deepEqual(nextCaps(hard, hard, 'up'), hard)
})

test('nextCaps: down at 0 stays at 0', () => {
  assert.deepEqual(nextCaps({ implementers: 0, total: 0 }, { implementers: 5, total: 9 }, 'down'), {
    implementers: 0,
    total: 0,
  })
})

test('nextCaps: up from 0 gives 1', () => {
  assert.deepEqual(nextCaps({ implementers: 0, total: 0 }, { implementers: 5, total: 9 }, 'up'), {
    implementers: 1,
    total: 1,
  })
})

test('nextCaps: a cap above a lowered hard cap comes down at the step none', () => {
  assert.deepEqual(nextCaps({ implementers: 6, total: 18 }, { implementers: 3, total: 9 }, 'none'), {
    implementers: 3,
    total: 9,
  })
})

const HEADER = 'time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note'
const row = (implementers, total, note = '') => `2026-12-09T21:09Z,39.2,2,21,${implementers},${total},5,9,${note}`
const log = (...rows) => [HEADER, ...rows, ''].join('\n')

test('lastSoftCaps: a text with no row gives null', () => {
  assert.equal(lastSoftCaps(''), null)
  assert.equal(lastSoftCaps(log()), null)
})

test('lastSoftCaps: the last row gives the soft caps, also with commas in the note', () => {
  assert.deepEqual(lastSoftCaps(log(row(4, 8), row(3, 7, 'one less, opus, reviews'))), { implementers: 3, total: 7 })
})

test('lastSoftCaps: a last row with soft caps 0,0 gives a hold that the step none keeps', () => {
  const soft = lastSoftCaps(log(row(4, 8), '2026-12-14T02:45Z,11.3,2,10,0,0,20,20,hold'))
  assert.deepEqual(soft, { implementers: 0, total: 0 })
  assert.deepEqual(nextCaps(soft, { implementers: 20, total: 20 }, 'none'), { implementers: 0, total: 0 })
})

test('lastSoftCaps: a last row with no valid soft cap gives null', () => {
  for (const [implementers, total] of [
    ['', 7],
    [3, ''],
    ['-1', 7],
    [3, 2.5],
  ]) {
    assert.equal(lastSoftCaps(log(row(4, 8), row(implementers, total))), null, `${implementers},${total}`)
  }
})
