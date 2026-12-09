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
