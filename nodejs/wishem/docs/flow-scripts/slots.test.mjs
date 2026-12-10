// Usage: node --test slots.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_LIMITS } from './limits.mjs'
import { buildSlots, CSV_HEADER, fillLine, RATE_ALARM } from './slots.mjs'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const MIN = 60_000
const iso = (minutesAgo) => new Date(NOW - minutesAgo * MIN).toISOString()
const claim = (id, slot, extra = {}) => ({
  id,
  issue: 1,
  role: 'implementer',
  slot,
  milestone: null,
  parent: null,
  session: 'S1',
  since: iso(30),
  ...extra,
})
const state = (agents, released = [], reopens = []) => ({ agents, released, reopens })
const build = (over = {}) =>
  buildSlots({
    state: state([]),
    limits: DEFAULT_LIMITS,
    limitsError: null,
    unread: [],
    previous: null,
    now: NOW,
    ...over,
  })

test('slots: held, cap, and free for each kind, and the claims grouped by milestone with the parent', () => {
  const agents = [
    claim('a', 'implementation', { milestone: 30, parent: 'p' }),
    claim('b', 'implementation'),
    claim('c', 'fable', { milestone: 30 }),
    claim('d', 'milestone'),
  ]
  const { kinds } = build({ state: state(agents), unread: [agents[1]] })
  assert.deepEqual(
    Object.fromEntries(Object.entries(kinds).map(([kind, { held, cap, free }]) => [kind, [held, cap, free]])),
    { implementation: [2, 3, 1], fable: [1, 2, 1], milestone: [1, 1, 0], total: [3, 9, 6] },
  )
  assert.deepEqual(Object.keys(kinds.implementation.milestones).sort(), ['30', 'none'])
  assert.deepEqual(kinds.implementation.milestones['30'], [
    {
      id: 'a',
      issue: 1,
      role: 'implementer',
      slot: 'implementation',
      parent: 'p',
      session: 'S1',
      since: iso(30),
      verdict: 'live',
    },
  ])
  assert.equal(kinds.implementation.milestones.none[0].verdict, 'unread')
})

test('slots: freeSince keeps the time while the kind stays free, and resets after it was full', () => {
  const first = build({ previous: null })
  assert.equal(first.kinds.implementation.freeSince, new Date(NOW).toISOString())
  assert.equal(first.kinds.implementation.freeMin, 0)
  const second = build({ now: NOW + 14 * MIN, previous: { kinds: first.kinds } })
  assert.equal(second.kinds.implementation.freeSince, first.kinds.implementation.freeSince)
  assert.equal(second.kinds.implementation.freeMin, 14)
  const full = state([claim('a', 'implementation'), claim('b', 'implementation'), claim('c', 'implementation')])
  const third = build({ state: full, now: NOW + 15 * MIN, previous: { kinds: second.kinds } })
  assert.equal(third.kinds.implementation.freeMin, null)
  const fourth = build({ now: NOW + 20 * MIN, previous: { kinds: third.kinds } })
  assert.equal(fourth.kinds.implementation.freeSince, new Date(NOW + 20 * MIN).toISOString())
})

const releases = (reconcileCount, total) =>
  Array.from({ length: total }, (_, at) => ({
    id: `r${at}`,
    at: iso(60),
    by: at < reconcileCount ? 'reconcile' : 'hook',
  }))

test('slots: the rate of reconcile releases gives an alarm above 10 percent, with no minimum count', () => {
  assert.equal(RATE_ALARM, 0.1)
  assert.deepEqual(
    [build({ state: state([], releases(1, 10)) }).reconcile].map(({ released, total, alarm }) => [
      released,
      total,
      alarm,
    ]),
    [[1, 10, false]],
  )
  const two = build({ state: state([], releases(2, 10)) }).reconcile
  assert.deepEqual([two.released, two.total, two.rate, two.alarm], [2, 10, 0.2, true])
  assert.equal(build({ state: state([], releases(1, 1)) }).reconcile.alarm, true)
  assert.deepEqual(build().reconcile, { released: 0, total: 0, rate: 0, alarm: false, reopened: 0 })
})

test('slots: releases and reopens older than 24 hours do not count', () => {
  const old = [{ id: 'o', at: iso(25 * 60), by: 'reconcile' }]
  const result = build({ state: state([], old, [iso(25 * 60), iso(60)]) }).reconcile
  assert.deepEqual([result.total, result.reopened], [0, 1])
})

test('slots: a fault of limits.json is the error text and the defaults apply', () => {
  assert.equal(build({ limitsError: 'caps.total is not a number' }).error, 'caps.total is not a number')
  assert.equal(build().error, null)
})

test('slot fill: one line with the time and the held and cap of each kind, and the header names the columns', () => {
  const slots = build({ state: state([claim('a', 'implementation'), claim('d', 'milestone')]) })
  assert.equal(
    CSV_HEADER,
    'time,implementation_held,implementation_cap,fable_held,fable_cap,milestone_held,milestone_cap,total_held,total_cap',
  )
  assert.equal(fillLine(slots, NOW), '2026-12-10T12:00:00.000Z,1,3,0,2,1,1,1,9')
})

test('slot fill: appendFill writes the header one time and one line for each call', async () => {
  const { appendFill } = await import('./slots.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'slots-'))
  try {
    const slots = build()
    appendFill(dir, slots, NOW)
    appendFill(dir, slots, NOW + MIN)
    const lines = readFileSync(join(dir, 'slot-fill.csv'), 'utf8').trimEnd().split('\n')
    assert.equal(lines.length, 3)
    assert.equal(lines[0], CSV_HEADER)
    writeFileSync(join(dir, 'x'), '')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
