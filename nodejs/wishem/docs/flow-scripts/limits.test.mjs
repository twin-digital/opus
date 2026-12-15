// Usage: node --test limits.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'
import {
  DEFAULT_LIMITS,
  FLOW_NUMBERS,
  MAX_HEAVY_SLOTS,
  flowDifferences,
  heavySlotCount,
  loadLimits,
  slotLockNames,
} from './limits.mjs'

const FLOW = readFileSync(join(import.meta.dirname, '../autonomous-flow.md'), 'utf8')
/** Writes `limits.json` in a new state folder. Returns the path of the file. */
const file = (content) => {
  const path = join(fresh(), 'control/limits.json')
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content))
  return path
}

test('a missing file gives the defaults of the code and no fault', () => {
  const result = loadLimits(join(fresh(), 'control/none.json'))
  assert.deepEqual(result, { limits: DEFAULT_LIMITS, faults: [], exists: false })
  assert.notEqual(result.limits, DEFAULT_LIMITS)
})
test('the defaults of the UI start are 4 runs and a Docker host memory of 75 %', () => {
  assert.equal(DEFAULT_LIMITS.caps.uiRuns, 4)
  assert.equal(DEFAULT_LIMITS.stops.dockerMemPct, 75)
})
test('a value of the file replaces the default, and each other value stays', () => {
  const { limits, faults, exists } = loadLimits(
    file({ caps: { total: 7 }, stops: { minFreeGb: 4 }, heavySlots: 3, gates: { G2: false }, pace: { x: 1 } }),
  )
  assert.deepEqual(faults, [])
  assert.equal(exists, true)
  assert.deepEqual(limits.caps, { ...DEFAULT_LIMITS.caps, total: 7 })
  assert.deepEqual(limits.stops, { ...DEFAULT_LIMITS.stops, minFreeGb: 4 })
  assert.equal(limits.heavySlots, 3)
  assert.deepEqual(limits.gates, { G1: true, G2: false, G3: true, G4: true, hookCheck: true })
})
test('a value that is not valid gives a fault, and the default stays', () => {
  const { limits, faults } = loadLimits(
    file({ caps: { total: '7', implementers: -1 }, stops: { anonPct: null }, heavySlots: 0, gates: { G1: 'off' } }),
  )
  assert.deepEqual(faults, [
    'caps.implementers is not a number of 0 or more',
    'caps.total is not a number of 0 or more',
    'stops.anonPct is not a number of 0 or more',
    'heavySlots is not a whole number from 1 to 10',
    'gates.G1 is not true or false',
  ])
  assert.deepEqual(limits, DEFAULT_LIMITS)
})
test('a file that does not parse gives one fault and the defaults', () => {
  for (const content of ['{ "caps": ', '[1]', 'null']) {
    const { limits, faults, exists } = loadLimits(file(content))
    assert.equal(faults.length, 1)
    assert.match(faults[0], /^the file is not a JSON object/)
    assert.deepEqual(limits, DEFAULT_LIMITS)
    assert.equal(exists, true)
  }
})

test('the heavy slots: the owner number is the maximum, and the file heavy-slots can give a lower number', () => {
  const state = (heavySlots, slotFile) => {
    const dir = fresh()
    writeFileSync(join(dir, 'control/limits.json'), JSON.stringify(heavySlots === undefined ? {} : { heavySlots }))
    if (slotFile !== undefined) writeFileSync(join(dir, 'heavy-slots'), slotFile)
    return dir
  }
  assert.equal(heavySlotCount(state(3)), 3)
  assert.equal(heavySlotCount(state(3, '2\n')), 2)
  assert.equal(heavySlotCount(state(2, '4\n')), 2)
  assert.equal(heavySlotCount(state(4, '0\n')), 1)
  assert.equal(heavySlotCount(state(4, 'many')), 4)
  // No owner number: the file applies, as before, with the default 2 and the maximum 4.
  assert.equal(heavySlotCount(state(undefined, '4\n')), 4)
  assert.equal(heavySlotCount(state(undefined, '11\n')), 10)
  assert.equal(heavySlotCount(state(undefined)), 2)
  // A number that is not valid does not apply.
  assert.equal(heavySlotCount(state('x', '3\n')), 3)
  const broken = fresh()
  writeFileSync(join(broken, 'control/limits.json'), 'not JSON')
  assert.equal(heavySlotCount(broken), 2)
  const none = fresh()
  mkdirSync(join(none, 'x'))
  assert.equal(heavySlotCount(join(none, 'missing')), 2)
})

test('the flow file gives each number of FLOW_NUMBERS, and each one is the default of the code', () => {
  assert.deepEqual(flowDifferences(DEFAULT_LIMITS, FLOW), [])
  assert.deepEqual(
    FLOW_NUMBERS.map(([path]) => path),
    [
      'caps.implementers',
      'caps.total',
      'caps.fableSlots',
      'caps.uiRuns',
      'heavySlots',
      'stops.anonPct',
      'stops.memoryPsi',
      'stops.minFreeGb',
      'stops.maxLogAgeMinutes',
      'stops.dockerMemPct',
    ],
  )
})
test('a number that differs from the flow file gives one line', () => {
  const limits = structuredClone(DEFAULT_LIMITS)
  limits.caps.total = 8
  limits.stops.anonPct = 80
  assert.deepEqual(flowDifferences(limits, FLOW), [
    'DIFFERS caps.total: limits.json gives 8, autonomous-flow.md gives 9',
    'DIFFERS stops.anonPct: limits.json gives 80, autonomous-flow.md gives 87',
  ])
})
test('a flow file that is not readable, or that has no number, gives one line', () => {
  assert.deepEqual(flowDifferences(DEFAULT_LIMITS, undefined), [
    'DIFFERS: autonomous-flow.md is not readable, and no number was compared',
  ])
  const lines = flowDifferences(DEFAULT_LIMITS, 'The owner set 3 implementation slots')
  assert.equal(lines.length, FLOW_NUMBERS.length - 1)
  assert.equal(
    lines[0],
    'DIFFERS caps.total: autonomous-flow.md gives no number (the pattern of limits.mjs found none)',
  )
})

test('slotLockNames gives one lock name for each slot, and keeps the names of slots 1 to 4', () => {
  const names = slotLockNames()
  assert.equal(names.length, MAX_HEAVY_SLOTS)
  assert.equal(new Set(names).size, MAX_HEAVY_SLOTS)
  assert.deepEqual(names.slice(0, 4), [
    'wishem-heavy.lock',
    'wishem-heavy-2.lock',
    'wishem-heavy-3.lock',
    'wishem-heavy-4.lock',
  ])
  assert.equal(slotLockNames(6).length, 6)
  assert.equal(slotLockNames(6)[5], 'wishem-heavy-6.lock')
})

test('breakTest.enabled is off by default and a boolean of the file replaces it', () => {
  assert.equal(DEFAULT_LIMITS.breakTest.enabled, false)
  assert.equal(loadLimits(file({ gates: { G1: false } })).limits.breakTest.enabled, false)
  assert.equal(loadLimits(file({ breakTest: { enabled: true } })).limits.breakTest.enabled, true)
  const bad = loadLimits(file({ breakTest: { enabled: 'yes' } }))
  assert.deepEqual(bad.faults, ['breakTest.enabled is not true or false'])
  assert.equal(bad.limits.breakTest.enabled, false)
})
