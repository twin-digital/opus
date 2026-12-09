// The owner's control of the milestones: control/milestones.json. It is the record of release.
// { "released": [38, 45], "order": [45, 38], "paused": { "38": { "since": "<time>", "by": "<who>" } } }
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONTROL, now, writeAtomic } from './control-lib.mjs'
import { milestoneState } from './milestone-state.mjs'

// A function: control-lib imports this module, so CONTROL is not ready at load time.
export const milestonesFile = () => join(CONTROL, 'milestones.json')
const EMPTY = () => ({ released: [], order: [], paused: {} })
const isNumber = (value) => Number.isInteger(Number(value)) && Number(value) > 0 && String(value).trim() !== ''

/** Returns the faults of the file. A missing file has no fault. */
export const milestoneFaults = (path = milestonesFile()) => {
  if (!existsSync(path)) return []
  let data
  try {
    data = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    return [`not JSON: ${error.message}`]
  }
  const faults = []
  for (const key of ['released', 'order']) {
    if (!Array.isArray(data[key])) {
      faults.push(`${key} is not a list`)
      continue
    }
    const seen = new Set()
    for (const item of data[key]) {
      if (!Number.isInteger(item) || item <= 0) faults.push(`${key}: ${item} is not a milestone number`)
      else if (seen.has(item)) faults.push(`${key}: ${item} is twice`)
      seen.add(item)
    }
  }
  if (!data.paused || typeof data.paused !== 'object' || Array.isArray(data.paused))
    faults.push('paused is not an object')
  else
    for (const key of Object.keys(data.paused))
      if (!isNumber(key)) faults.push(`paused: ${key} is not a milestone number`)
  return faults
}

/** Reads the file. A missing file gives the defaults. A file with faults throws. */
export const readControl = (path = milestonesFile()) => {
  if (!existsSync(path)) return EMPTY()
  const faults = milestoneFaults(path)
  if (faults.length) throw new Error(`milestones.json: ${faults.join('; ')}`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

const write = (data, path) => writeAtomic(path, `${JSON.stringify(data, null, 2)}\n`)

/** Releases one milestone, or takes its release back. */
export const setReleased = (number, released, path = milestonesFile()) => {
  if (!isNumber(number)) throw new Error(`${number} is not a milestone number`)
  const data = readControl(path)
  const n = Number(number)
  if (released === data.released.includes(n))
    throw new Error(`milestone ${n} is already ${released ? 'released' : 'held'}`)
  data.released = released ? [...data.released, n].sort((a, b) => a - b) : data.released.filter((item) => item !== n)
  write(data, path)
  return data
}

/** Pauses or resumes one milestone. */
export const setPaused = (number, paused, by, path = milestonesFile()) => {
  if (!isNumber(number)) throw new Error(`${number} is not a milestone number`)
  const data = readControl(path)
  if (paused) data.paused[String(number)] = { since: now(), by }
  else delete data.paused[String(number)]
  write(data, path)
  return data
}

/** Replaces the priority order. */
export const setOrder = (order, path = milestonesFile()) => {
  if (!Array.isArray(order)) throw new Error('order is not a list')
  const seen = new Set()
  for (const item of order) {
    if (!Number.isInteger(item) || item <= 0) throw new Error(`${item} is not a milestone number`)
    if (seen.has(item)) throw new Error(`${item} is twice in the order`)
    seen.add(item)
  }
  const data = readControl(path)
  data.order = order
  write(data, path)
  return data
}

const GROUP = (milestone) =>
  !milestone.released ? 1
  : milestone.state === 'complete' ? 2
  : 0

/**
 * Sets `released` and `state` (from the counts and `control.released`). Adds `priority` (released and not complete: 1, 2, ...) and `paused` to each milestone, and sorts them:
 * released by priority, then held, then complete. Released milestones not in `order` come last, lowest number first.
 */
export const applyControl = (milestones, control = EMPTY()) => {
  const rank = new Map(control.order.map((number, index) => [number, index]))
  const indexed = milestones.map((input, index) => {
    const released = control.released.includes(input.number)
    return { milestone: { ...input, released, state: milestoneState({ ...input, released }) }, index }
  })
  const key = ({ milestone }) => (rank.has(milestone.number) ? rank.get(milestone.number) : Infinity)
  const sorted = indexed.sort(
    (a, b) =>
      GROUP(a.milestone) - GROUP(b.milestone) ||
      (GROUP(a.milestone) === 0 ? key(a) - key(b) || a.milestone.number - b.milestone.number : a.index - b.index),
  )
  let priority = 0
  return sorted.map(({ milestone }) => ({
    ...milestone,
    priority: GROUP(milestone) === 0 ? ++priority : null,
    paused: Boolean(control.paused[String(milestone.number)]),
  }))
}

/** The one line for the lead: the order of the released milestones (M = milestone number), and the paused ones. */
export const orderLine = (milestones) => {
  const ranked = milestones.filter((milestone) => milestone.priority != null)
  const paused = ranked.filter((milestone) => milestone.paused)
  const name = (milestone) =>
    `M${milestone.number}${milestone.title ? ` ${milestone.title.replace(/^\[\w+\] /, '').slice(0, 30)}` : ''}`
  return `Milestone order: ${ranked.map(name).join(', ') || 'none'}${paused.length ? ` (paused: ${paused.map((milestone) => `M${milestone.number}`).join(', ')})` : ''}`
}
