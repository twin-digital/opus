// Usage: node --test milestone-control.test.mjs
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'

process.env.WISHEM_STATE_DIR = fresh()
const { applyControl, milestoneFaults, orderLine, readControl, setOrder, setPaused, setReleased } =
  await import('./milestone-control.mjs')

test('the order file sets the priority, keeps a paused milestone in place, and sorts the groups', () => {
  const shown = [
    { number: 39, open: 1 },
    { number: 41, open: 1, progress: 1 },
    { number: 30, open: 0, done: 3 },
    { number: 38, open: 1 },
  ]
  const out = applyControl(shown, {
    released: [41, 30, 38],
    order: [38, 99],
    paused: { 41: { since: 'x', by: 'owner' } },
  })
  assert.deepEqual(
    out.map((m) => [m.number, m.priority, m.paused]),
    [
      [38, 1, false],
      [41, 2, true],
      [39, null, false],
      [30, null, false],
    ],
  )
  assert.equal(orderLine(out), 'Milestone order: M38, M41 (paused: M41)')
  assert.equal(
    orderLine(applyControl(shown, { released: [41, 30, 38], order: [], paused: {} })),
    'Milestone order: M38, M41',
  )
})

test('a missing file gives the defaults; a release, a pause and an order change are written and checked', () => {
  const path = join(process.env.WISHEM_STATE_DIR, 'control/milestones.json')
  assert.deepEqual(readControl(path), { released: [], order: [], paused: {} })
  assert.deepEqual(milestoneFaults(path), [])
  setReleased(45, true, path)
  setReleased(41, true, path)
  assert.deepEqual(readControl(path).released, [41, 45])
  assert.throws(() => setReleased(41, true, path), /already released/)
  setReleased(41, false, path)
  assert.throws(() => setReleased(41, false, path), /already held/)
  assert.deepEqual(readControl(path).released, [45])
  setPaused(41, true, 'owner', path)
  setOrder([45, 41], path)
  assert.deepEqual(readControl(path).order, [45, 41])
  assert.equal(readControl(path).paused['41'].by, 'owner')
  setPaused(41, false, 'owner', path)
  assert.deepEqual(readControl(path).paused, {})
  assert.throws(() => setOrder([45, 45], path), /twice/)
  assert.throws(() => setPaused('x', true, 'owner', path), /not a milestone number/)
  writeFileSync(path, JSON.stringify({ released: [2, 2], order: [1, 1, 'x'], paused: { a: {} } }))
  assert.deepEqual(milestoneFaults(path), [
    'released: 2 is twice',
    'order: 1 is twice',
    'order: x is not a milestone number',
    'paused: a is not a milestone number',
  ])
  assert.throws(() => readControl(path), /milestones.json/)
  writeFileSync(path, '{')
  assert.equal(milestoneFaults(path).length, 1)
})

test('a file with a wrong shape gives the faults of its keys', () => {
  const path = join(process.env.WISHEM_STATE_DIR, 'control/milestones.json')
  writeFileSync(path, JSON.stringify({ released: [], order: 'x', paused: {} }))
  assert.deepEqual(milestoneFaults(path), ['order is not a list'])
  writeFileSync(path, JSON.stringify({ released: [], order: [], paused: [] }))
  assert.deepEqual(milestoneFaults(path), ['paused is not an object'])
  writeFileSync(path, JSON.stringify({ released: [], order: [] }))
  assert.deepEqual(milestoneFaults(path), ['paused is not an object'])
  writeFileSync(path, JSON.stringify({ released: [], order: [], paused: { 0: {}, 1.5: {}, '': {}, 7: {} } }))
  assert.deepEqual(milestoneFaults(path), [
    'paused: 0 is not a milestone number',
    'paused: 1.5 is not a milestone number',
    'paused:  is not a milestone number',
  ])
})

test('setOrder and setPaused refuse a wrong value and write nothing; a pause has a time stamp', () => {
  const path = join(process.env.WISHEM_STATE_DIR, 'control/milestones.json')
  writeFileSync(path, JSON.stringify({ released: [], order: [5], paused: {} }))
  for (const bad of [[0], [-1], [1.5], ['3']]) assert.throws(() => setOrder(bad, path), /not a milestone number/)
  assert.throws(() => setOrder('5', path), /not a list/)
  for (const bad of [0, -2, 1.5, '', ' ', 'x'])
    assert.throws(() => setPaused(bad, true, 'owner', path), /not a milestone number/)
  assert.deepEqual(readControl(path), { released: [], order: [5], paused: {} })
  const data = setPaused(9, true, 'owner', path)
  assert.match(data.paused['9'].since, /^\d{4}-\d\d-\d\dT/)
  assert.equal(data.paused['9'].by, 'owner')
})

test('released milestones come first, then held, then complete, each group in its input order', () => {
  const shown = [
    { number: 1, open: 0, done: 2 },
    { number: 2, open: 1 },
    { number: 3, open: 1 },
    { number: 4, open: 0, done: 2 },
    { number: 5, open: 1 },
    { number: 6, open: 0, done: 2 },
  ]
  const out = applyControl(shown, { released: [1, 3, 6], order: [], paused: {} })
  assert.deepEqual(
    out.map((m) => m.number),
    [3, 2, 4, 5, 1, 6],
  )
  assert.deepEqual(
    out.map((m) => m.priority),
    [1, null, null, null, null, null],
  )
})

test('the order line strips the tag of the title, cuts it at 30 characters, and has "none" for no milestone', () => {
  const long = 'x'.repeat(40)
  const line = orderLine([
    { number: 7, title: '[WSH] Smooth motion', priority: 1, paused: false },
    { number: 8, title: `[WSH] ${long}`, priority: 2, paused: false },
  ])
  assert.equal(line, `Milestone order: M7 Smooth motion, M8 ${'x'.repeat(30)}`)
  assert.equal(orderLine([]), 'Milestone order: none')
})

test('the order overrides the number order, and a milestone not in the order comes after the listed ones', () => {
  const shown = [
    { number: 38, open: 1 },
    { number: 41, open: 1 },
    { number: 50, open: 1 },
  ]
  const out = applyControl(shown, { released: [38, 41, 50], order: [41, 38], paused: {} })
  assert.deepEqual(
    out.map((m) => [m.number, m.priority]),
    [
      [41, 1],
      [38, 2],
      [50, 3],
    ],
  )
})

test('the released list marks a milestone released or held, and sets its state from the counts', () => {
  const shown = [
    { number: 10, open: 2, done: 1 },
    { number: 11, open: 2, done: 1, released: true, state: 'paused' },
    { number: 12, open: 0, done: 4 },
    { number: 13, open: 3, progress: 1 },
  ]
  const out = applyControl(shown, { released: [10, 12], order: [], paused: {} })
  assert.deepEqual(
    out.map((m) => [m.number, m.released, m.state]),
    [
      [10, true, 'paused'],
      [11, false, 'held'],
      [13, false, 'progress'],
      [12, true, 'complete'],
    ],
  )
})

test('a list of released milestones that is not a list of numbers is a fault', () => {
  const path = join(process.env.WISHEM_STATE_DIR, 'control/milestones.json')
  writeFileSync(path, JSON.stringify({ released: 'x', order: [], paused: {} }))
  assert.deepEqual(milestoneFaults(path), ['released is not a list'])
  writeFileSync(path, JSON.stringify({ released: [0], order: [], paused: {} }))
  assert.deepEqual(milestoneFaults(path), ['released: 0 is not a milestone number'])
})
