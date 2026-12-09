// Usage: node --test milestone-control.test.mjs
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'

process.env.WISHEM_STATE_DIR = fresh()
const { applyControl, milestoneFaults, orderLine, readControl, setOrder, setPaused } =
  await import('./milestone-control.mjs')

test('the order file sets the priority, keeps a paused milestone in place, and sorts the groups', () => {
  const shown = [
    { number: 39, released: false, state: 'held' },
    { number: 41, released: true, state: 'progress' },
    { number: 30, released: true, state: 'complete' },
    { number: 38, released: true, state: 'todo' },
  ]
  const out = applyControl(shown, { order: [38, 99], paused: { 41: { since: 'x', by: 'owner' } } })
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
  assert.equal(orderLine(applyControl(shown, { order: [], paused: {} })), 'Milestone order: M38, M41')
})

test('a missing file gives the defaults; a pause and an order change are written and checked', () => {
  const path = join(process.env.WISHEM_STATE_DIR, 'control/milestones.json')
  assert.deepEqual(readControl(path), { order: [], paused: {} })
  assert.deepEqual(milestoneFaults(path), [])
  setPaused(41, true, 'owner', path)
  setOrder([45, 41], path)
  assert.deepEqual(readControl(path).order, [45, 41])
  assert.equal(readControl(path).paused['41'].by, 'owner')
  setPaused(41, false, 'owner', path)
  assert.deepEqual(readControl(path).paused, {})
  assert.throws(() => setOrder([45, 45], path), /twice/)
  assert.throws(() => setPaused('x', true, 'owner', path), /not a milestone number/)
  writeFileSync(path, JSON.stringify({ order: [1, 1, 'x'], paused: { a: {} } }))
  assert.deepEqual(milestoneFaults(path), [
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
  writeFileSync(path, JSON.stringify({ order: 'x', paused: {} }))
  assert.deepEqual(milestoneFaults(path), ['order is not a list'])
  writeFileSync(path, JSON.stringify({ order: [], paused: [] }))
  assert.deepEqual(milestoneFaults(path), ['paused is not an object'])
  writeFileSync(path, JSON.stringify({ order: [] }))
  assert.deepEqual(milestoneFaults(path), ['paused is not an object'])
  writeFileSync(path, JSON.stringify({ order: [], paused: { 0: {}, 1.5: {}, '': {}, 7: {} } }))
  assert.deepEqual(milestoneFaults(path), [
    'paused: 0 is not a milestone number',
    'paused: 1.5 is not a milestone number',
    'paused:  is not a milestone number',
  ])
})

test('setOrder and setPaused refuse a wrong value and write nothing; a pause has a time stamp', () => {
  const path = join(process.env.WISHEM_STATE_DIR, 'control/milestones.json')
  writeFileSync(path, JSON.stringify({ order: [5], paused: {} }))
  for (const bad of [[0], [-1], [1.5], ['3']]) assert.throws(() => setOrder(bad, path), /not a milestone number/)
  assert.throws(() => setOrder('5', path), /not a list/)
  for (const bad of [0, -2, 1.5, '', ' ', 'x'])
    assert.throws(() => setPaused(bad, true, 'owner', path), /not a milestone number/)
  assert.deepEqual(readControl(path), { order: [5], paused: {} })
  const data = setPaused(9, true, 'owner', path)
  assert.match(data.paused['9'].since, /^\d{4}-\d\d-\d\dT/)
  assert.equal(data.paused['9'].by, 'owner')
})

test('released milestones come first, then held, then complete, each group in its input order', () => {
  const shown = [
    { number: 1, released: true, state: 'complete' },
    { number: 2, released: false, state: 'held' },
    { number: 3, released: true, state: 'todo' },
    { number: 4, released: false, state: 'complete' },
    { number: 5, released: false, state: 'held' },
    { number: 6, released: true, state: 'complete' },
  ]
  const out = applyControl(shown)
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
    { number: 38, released: true, state: 'todo' },
    { number: 41, released: true, state: 'todo' },
    { number: 50, released: true, state: 'todo' },
  ]
  const out = applyControl(shown, { order: [41, 38], paused: {} })
  assert.deepEqual(
    out.map((m) => [m.number, m.priority]),
    [
      [41, 1],
      [38, 2],
      [50, 3],
    ],
  )
})
