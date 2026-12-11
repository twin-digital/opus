// Usage: node --test lead-slot-hook.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { briefHead } from './brief-head.mjs'
import { fresh, run } from './control-fixture.mjs'
import { decide, freeSlots, hook, stopLine, throttled } from './lead-slot-hook.mjs'

const NOW = new Date('2026-12-11T09:00:00.000Z')
const lib =
  (over = {}) =>
  () => ({
    scanAgents: () => ({ agents: [] }),
    slotView: () => ({ work: [] }),
    softCaps: () => ({ implementers: 2 }),
    ...over,
  })
const deps = (state, over = {}) => ({ state, lib: lib(), now: () => NOW, notify: () => {}, ...over })
const read = (state, file) => (existsSync(join(state, file)) ? readFileSync(join(state, file), 'utf8') : '')
const rows = (state) => read(state, 'hook-faults.csv').split('\n').filter(Boolean)

test('freeSlots takes slotView as an input and uses the lower cap', () => {
  const slotView = () => ({ work: [1] })
  assert.deepEqual(freeSlots({ agents: [], caps: { implementers: 5 }, soft: { implementers: 3 }, slotView }), {
    free: 2,
    limit: 3,
    used: 1,
  })
  assert.equal(freeSlots({ agents: [], caps: {}, soft: {}, slotView }), null)
})

test('stopLine, throttled, and decide', () => {
  const slots = { free: 1, limit: 2, used: 1 }
  assert.equal(stopLine({}, slots, NOW), '2026-12-11T09:00:00.000Z,blocked,1,1,2\n')
  assert.equal(stopLine({ stop_hook_active: true }, slots, NOW), '2026-12-11T09:00:00.000Z,passed,1,1,2\n')
  assert.equal(stopLine({}, { ...slots, free: 0 }, NOW), null)
  assert.equal(throttled({ unitsPerHour: 9 }, { slotDownAbove: 5 }), true)
  assert.equal(throttled({ unitsPerHour: 3 }, { slotDownAbove: 5 }), false)
  assert.equal(decide({ stop_hook_active: true }, slots), null)
  assert.ok(decide({}, slots).reason.endsWith(`A valid brief head:\n${briefHead()}`))
})

test('the stop text names R-037 and no expired rule', () => {
  const { reason } = decide({}, { free: 1, limit: 2, used: 1 })
  assert.match(reason, /Choose the work by R-037\./)
  assert.doesNotMatch(reason, /R-023|R-029|R-035/)
})

test('a first stop with a free slot blocks and adds one stop row', async () => {
  const state = fresh()
  const out = await hook({}, deps(state))
  assert.equal(out.decision, 'block')
  assert.ok(out.reason.startsWith('2 implementation slot(s) are free'))
  assert.ok(out.reason.endsWith(`\nA valid brief head:\n${briefHead()}`))
  const lines = rows(state)
  assert.equal(lines.length, 2)
  assert.match(lines[1], /^2026-12-11T09:00:00\.000Z,lead-slot-hook,stop,"2 implementation slot\(s\) are free/)
  assert.match(read(state, 'lead-stops.csv'), /blocked,2,0,2\n$/)
})

test('a second stop passes with no fault row', async () => {
  const state = fresh()
  assert.equal(await hook({ stop_hook_active: true }, deps(state)), null)
  assert.equal(rows(state).length, 0)
  assert.match(read(state, 'lead-stops.csv'), /passed,2,0,2\n$/)
})

test('no free slot gives no block and no row', async () => {
  const state = fresh()
  const full = lib({ slotView: () => ({ work: [1, 2] }) })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
  assert.equal(read(state, 'lead-stops.csv'), '')
})

test('hold and hook-off give nothing', async () => {
  for (const name of ['hold', 'hook-off']) {
    const state = fresh()
    writeFileSync(join(state, 'control', name), '')
    assert.equal(await hook({}, deps(state)), null)
    assert.equal(rows(state).length, 0)
  }
})

test('a throttled pace gives nothing', async () => {
  const state = fresh()
  writeFileSync(join(state, 'control/limits.json'), JSON.stringify({ caps: {}, pace: { slotDownAbove: 5 } }))
  const hot = lib({ softCaps: () => ({ implementers: 2, unitsPerHour: 9 }) })
  assert.equal(await hook({}, deps(state, { lib: hot })), null)
  assert.equal(rows(state).length, 0)
})

test('a lib that throws gives one error line and no block', async () => {
  const state = fresh()
  const bad = () => {
    throw new Error('lib missing')
  }
  assert.equal(await hook({}, deps(state, { lib: bad })), null)
  assert.equal(rows(state).length, 0)
  const log = read(state, 'control/hook-errors.log').trim().split('\n')
  assert.equal(log.length, 1)
  assert.match(log[0], /lead-slot-hook: lib missing$/)
})

test('a second stop with the stop-ping file calls notify; a first stop does not', async () => {
  const state = fresh()
  writeFileSync(join(state, 'control/stop-ping'), '')
  const sent = []
  const notify = (...args) => sent.push(args)
  await hook({}, deps(state, { notify }))
  assert.equal(sent.length, 0)
  await hook({ stop_hook_active: true }, deps(state, { notify }))
  assert.equal(sent.length, 1)
  assert.match(sent[0][0], /stopped twice with 2 of 2/)
})

test('the script blocks with the stub agents-lib of the state folder', () => {
  const state = fresh()
  mkdirSync(join(state, 'tools'))
  writeFileSync(
    join(state, 'tools/agents-lib.mjs'),
    'export const scanAgents=()=>({agents:[]});export const slotView=()=>({work:[]});export const softCaps=()=>({implementers:2})',
  )
  const result = run(state, 'lead-slot-hook.mjs', [], '{}')
  assert.equal(result.code, 0, result.err)
  const out = JSON.parse(result.out)
  assert.equal(out.decision, 'block')
  assert.ok(out.reason.endsWith(briefHead()))
  assert.match(rows(state)[1], /,lead-slot-hook,stop,"2 implementation slot/)
})

const limitsWith = (state, caps) =>
  writeFileSync(join(state, 'control/limits.json'), JSON.stringify({ caps, pace: {} }))
const agentsOf = (work, fable, other) => ({
  work: Array(work).fill(1),
  fable: Array(fable).fill(1),
  other: Array(other).fill(1),
})

test('free implementer slots and a full total give no block and no row', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 6, fableSlots: 2 })
  const full = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => agentsOf(3, 2, 1) })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
  assert.equal(read(state, 'lead-stops.csv'), '')
})

test('free implementer slots and room in the total block', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 7, fableSlots: 2 })
  const room = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => agentsOf(3, 2, 1) })
  const out = await hook({}, deps(state, { lib: room }))
  assert.equal(out.decision, 'block')
  assert.ok(out.reason.startsWith('1 implementation slot(s) are free (3 of 4'))
})

test('a free Fable slot and a full total give no block', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 6, fableSlots: 2 })
  const full = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => agentsOf(4, 1, 1) })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
})

test('the total room limits the free count', () => {
  const slotView = () => agentsOf(1, 1, 1)
  const slots = freeSlots({ agents: [], caps: { implementers: 4, total: 5 }, soft: {}, slotView })
  assert.equal(slots.free, 2)
  assert.equal(freeSlots({ agents: [], caps: { implementers: 4, total: 3 }, soft: {}, slotView }).free, 0)
})

test('the children of a sublead count in the total', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 7 })
  const sub = { children: [1] }
  const view = { work: [sub, sub, sub], fable: [], other: [1] }
  assert.equal(
    freeSlots({ agents: [], caps: { implementers: 4, total: 7 }, soft: { implementers: 4 }, slotView: () => view })
      .free,
    0,
  )
  const full = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => view })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
})
