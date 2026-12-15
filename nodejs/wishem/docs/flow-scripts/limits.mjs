// The numbers of the owner: `control/limits.json` of the state folder, with the values of this file as the defaults.
// `dispatch-check.mjs` (the caps and the resource stops), `heavy.mjs` (the heavy slots, `stops.anonPct`, and `testWorkers`), `ui-room.mjs` (`caps.uiRuns`, `stops.dockerMemPct`, and `stops.maxLogAgeMinutes`), the gates G1 to G4, and the dispatch check of the hook (`gates.hookCheck`) read it.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'

/** The values that apply when `limits.json` does not give a value. */
export const DEFAULT_LIMITS = {
  caps: { implementers: 3, total: 9, fableSlots: 2, milestoneSlot: 1, uiRuns: 4 },
  heavySlots: 2,
  stops: { anonPct: 87, memoryPsi: 10, minFreeGb: 10, maxLogAgeMinutes: 3, dockerMemPct: 75 },
  gates: { G1: true, G2: true, G3: true, G4: true, hookCheck: true },
  breakTest: { enabled: false },
}
export const MAX_HEAVY_SLOTS = 10
/** The lock file names of the heavy slots: slot 1 has no number, slot N has `-N`. */
export const slotLockNames = (count = MAX_HEAVY_SLOTS) =>
  Array.from({ length: count }, (_, i) => (i === 0 ? 'wishem-heavy.lock' : `wishem-heavy-${i + 1}.lock`))
export const limitsFile = (stateDir = STATE_DIR) => join(stateDir, 'control', 'limits.json')

const count = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0
const slots = (value) => Number.isInteger(value) && value >= 1 && value <= MAX_HEAVY_SLOTS

/**
 * Reads `limits.json`. Returns `{ limits, faults, exists }`. `limits` has each value of DEFAULT_LIMITS: the value
 * of the file when it is valid, else the default. `faults` has one text for each value that is not valid.
 */
export const loadLimits = (file = limitsFile()) => {
  const limits = structuredClone(DEFAULT_LIMITS)
  if (!existsSync(file)) return { limits, faults: [], exists: false }
  let raw
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('it holds no object')
  } catch (error) {
    return { limits, faults: [`the file is not a JSON object: ${error.message}`], exists: true }
  }
  const faults = []
  const take = (section, valid, what) => {
    for (const key of Object.keys(DEFAULT_LIMITS[section])) {
      const value = raw[section]?.[key]
      if (value === undefined) continue
      if (valid(value)) limits[section][key] = value
      else faults.push(`${section}.${key} is not ${what}`)
    }
  }
  take('caps', count, 'a number of 0 or more')
  take('stops', count, 'a number of 0 or more')
  if (raw.heavySlots !== undefined) {
    if (slots(raw.heavySlots)) limits.heavySlots = raw.heavySlots
    else faults.push(`heavySlots is not a whole number from 1 to ${MAX_HEAVY_SLOTS}`)
  }
  take('gates', (value) => typeof value === 'boolean', 'true or false')
  take('breakTest', (value) => typeof value === 'boolean', 'true or false')
  return { limits, faults, exists: true }
}

/** Returns `false` only when `limits.json` turns the gate off. A file that is not readable leaves each gate on. */
export const gateOn = (id, file = limitsFile()) => {
  try {
    return loadLimits(file).limits.gates[id] !== false
  } catch {
    return true
  }
}

/** Returns `true` only when `limits.json` sets `breakTest.enabled` to `true`. A missing key or a file that is not readable gives `false`. */
export const breakTestOn = (file = limitsFile()) => {
  try {
    return loadLimits(file).limits.breakTest.enabled === true
  } catch {
    return false
  }
}

/**
 * Returns the number of heavy slots. `heavySlots` of `limits.json` is the maximum. The file `heavy-slots` of the
 * state folder can give a lower number. With no valid `heavySlots`, the file applies (default 2, at most 10).
 */
export const heavySlotCount = (stateDir = STATE_DIR) => {
  let owner
  try {
    const raw = JSON.parse(readFileSync(limitsFile(stateDir), 'utf8'))
    if (slots(raw?.heavySlots)) owner = raw.heavySlots
  } catch {
    // No owner number.
  }
  let step
  try {
    step = Number.parseInt(readFileSync(join(stateDir, 'heavy-slots'), 'utf8'), 10)
  } catch {
    // No file.
  }
  const base = Number.isInteger(step) ? step : (owner ?? DEFAULT_LIMITS.heavySlots)
  return Math.min(Math.max(base, 1), owner ?? MAX_HEAVY_SLOTS)
}

/** Returns `testWorkers` of `limits.json` (a whole number of 1 or more), or undefined when it gives none. */
export const testWorkerCount = (stateDir = STATE_DIR) => {
  try {
    const value = JSON.parse(readFileSync(limitsFile(stateDir), 'utf8'))?.testWorkers
    return Number.isInteger(value) && value >= 1 ? value : undefined
  } catch {
    return undefined
  }
}

/** Where `autonomous-flow.md` gives each number: the path in the limits, and a pattern with the number as group 1. */
export const FLOW_NUMBERS = [
  ['caps.implementers', /The owner set (\d+) implementation slots/],
  ['caps.total', /at one time, of each kind, is at most (\d+)/],
  ['caps.fableSlots', /(\d+) Fable slots are for these issues only/],
  ['caps.uiRuns', /(\d+) UI test run/],
  ['heavySlots', /set (\d+) heavy slots/],
  ['stops.anonPct', /memory below (\d+) %/],
  ['stops.memoryPsi', /a memory pressure below (\d+)/],
  ['stops.minFreeGb', /(\d+) GB free in `\/tmp`/],
  ['stops.maxLogAgeMinutes', /a resource log that is at most (\d+) minutes old/],
  ['stops.dockerMemPct', /a Docker host memory above (\d+) %/],
]

/** Returns the text of `autonomous-flow.md`: the file beside this folder, else the copy of the state folder. */
export const readFlowFile = () => {
  for (const file of [
    join(import.meta.dirname, '..', 'autonomous-flow.md'),
    join(STATE_DIR, 'main', 'autonomous-flow.md'),
  ]) {
    if (existsSync(file)) return readFileSync(file, 'utf8')
  }
  return undefined
}

/** Returns one line for each number of FLOW_NUMBERS that the limits and the text of the flow file give differently. */
export const flowDifferences = (limits, text) => {
  if (text === undefined) return ['DIFFERS: autonomous-flow.md is not readable, and no number was compared']
  return FLOW_NUMBERS.flatMap(([path, pattern]) => {
    const found = pattern.exec(text)?.[1]
    const value = path.split('.').reduce((at, key) => at?.[key], limits)
    if (found === undefined)
      return [`DIFFERS ${path}: autonomous-flow.md gives no number (the pattern of limits.mjs found none)`]
    return Number(found) === value ?
        []
      : [`DIFFERS ${path}: limits.json gives ${value}, autonomous-flow.md gives ${found}`]
  })
}

export const HEAVY_TIMEOUT_MS = 140_000
/** The time limit of a unit-test part of check-change.mjs. */
export const UNIT_TIMEOUT_MS = 540_000

/** Gives the time limit of a heavy.mjs run from its environment. */
export const heavyTimeoutMs = (env) =>
  Number.parseInt(env.WISHEM_HEAVY_TIMEOUT_MS ?? '', 10) ||
  (env.WISHEM_HEAVY_UNIT === '1' ? UNIT_TIMEOUT_MS : HEAVY_TIMEOUT_MS)
