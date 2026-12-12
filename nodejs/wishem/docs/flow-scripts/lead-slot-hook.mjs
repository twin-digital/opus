#!/usr/bin/env node
// Stop hook of the lead session: it blocks the first turn end while an implementation slot under the soft cap is free and caps.total has room.
// Usage: node lead-slot-hook.mjs < hook-input.json. A second stop in a row (stop_hook_active) always passes.
// Each stop with a free slot goes to lead-stops.csv: blocked (first stop) or passed (second stop, slot still free).
// Each block adds one row (class stop) to hook-faults.csv. The reason ends with the brief head.
// A passed stop sends a Pushover notice through notify.mjs only while the file control/stop-ping exists.
// It does nothing while the last pace check is above pace.slotDownAbove.
// A fault never blocks: it goes to control/hook-errors.log. The file control/hook-off or control/hold makes it do nothing.
// It loads tools/agents-lib.mjs of the state folder at run time.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { briefHead } from './brief-head.mjs'
import { appendFault } from './hook-faults.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

/**
 * The free implementation slots: `{ free, limit, used }`, or null when no cap is known.
 * The total of caps.total (implementer, Fable, and other agents) limits `free`.
 */
export const freeSlots = ({ agents, caps, soft, slotView }) => {
  const hard = caps?.implementers ?? null,
    low = soft?.implementers ?? null
  const limit = hard != null && low != null ? Math.min(hard, low) : (low ?? hard)
  if (limit == null) return null
  const view = slotView(agents)
  const used = view.work.length
  const inTotal = [...view.work, ...(view.fable ?? []), ...(view.other ?? [])].reduce(
    (n, agent) => n + 1 + (agent.children?.length ?? 0),
    0,
  )
  const room = caps?.total != null ? Math.max(0, caps.total - inTotal) : Infinity
  return { free: Math.min(Math.max(0, limit - used), room), limit, used }
}

/** The lead-stops.csv line of one stop, or null when no slot is free. */
export const stopLine = (input, slots, now = new Date()) =>
  !slots || slots.free === 0 ?
    null
  : `${now.toISOString()},${input?.stop_hook_active ? 'passed' : 'blocked'},${slots.free},${slots.used},${slots.limit}\n`

const LINE = /^- M(\d+): (?:(\d{2}):(\d{2})Z|(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z))(?=\s|$)/

/** The newest time of each milestone in the no-start lines of a lead sheet. A short time after `now` is of the day before. */
export const lineTimes = (text, now) => {
  const times = new Map()
  for (const line of String(text ?? '').split('\n')) {
    const match = LINE.exec(line)
    if (!match) continue
    let time
    if (match[4]) time = new Date(match[4])
    else {
      time = new Date(now)
      time.setUTCHours(Number(match[2]), Number(match[3]), 0, 0)
      if (time > now) time.setUTCDate(time.getUTCDate() - 1)
    }
    if (Number.isNaN(time.getTime())) continue
    const number = Number(match[1])
    if (!times.has(number) || time > times.get(number)) times.set(number, time)
  }
  return times
}

/** The block state from the text of lead-stops.csv. null when the file has no blocked row. */
export const lastBlock = (csv) => {
  const rows = String(csv ?? '')
    .split('\n')
    .filter(Boolean)
    .map((row) => row.split(','))
  const at = rows.findLastIndex((row) => row[1] === 'blocked')
  if (at < 0) return null
  const time = new Date(rows[at][0])
  if (Number.isNaN(time.getTime())) return null
  return { time, linesMissing: rows.slice(at + 1).filter((row) => row[1] === 'lines-missing').length }
}

/** The released milestones with no line that is not before the minute of the block, in the order of released. */
export const missingLines = ({ released, times, block }) => {
  const from = Math.floor(block.getTime() / 60_000) * 60_000
  return released.filter((number) => !(times.get(number)?.getTime() >= from))
}

/** True when the last pace check is above pace.slotDownAbove: the lead throttles on purpose. */
export const throttled = (soft, pace) =>
  soft?.unitsPerHour != null && pace?.slotDownAbove != null && soft.unitsPerHour > pace.slotDownAbove

/** The hook output for one stop: a block object, or null to let the turn end. */
export const decide = (input, slots) => {
  if (input?.stop_hook_active || !slots || slots.free === 0) return null
  return {
    decision: 'block',
    reason:
      `${slots.free} implementation slot(s) are free (${slots.used} of ${slots.limit} in use; soft cap of pace-log.csv). ` +
      'Dispatch work into each free slot now (dispatch-check.mjs first). Choose the work by R-037. If no work can start, write one line in lead.md for each released milestone, in the order of control/milestones.json, with why no work can start; then end the turn.' +
      `\nA valid brief head:\n${briefHead()}`,
  }
}

/** The default dependencies: the state folder, the library of the state folder, the clock, and the notice. */
export const defaultDeps = (state = STATE_DIR) => ({
  state,
  lib: () => import(pathToFileURL(join(state, 'tools', 'agents-lib.mjs')).href),
  now: () => new Date(),
  notify: (text, title) =>
    spawn(process.execPath, [join(state, 'notify.mjs'), text, title], { detached: true, stdio: 'ignore' }).unref(),
})

/** Does the steps of one stop. Returns the output object or null. A fault goes to control/hook-errors.log. */
export const hook = async (input, deps = defaultDeps()) => {
  const { state } = deps
  try {
    if (['hook-off', 'hold'].some((name) => existsSync(join(state, 'control', name)))) return null
    const { caps, pace } = JSON.parse(readFileSync(join(state, 'control', 'limits.json'), 'utf8'))
    const { scanAgents, slotView, softCaps } = await deps.lib()
    const soft = softCaps()
    if (throttled(soft, pace)) return null
    const { agents, error } = scanAgents()
    if (error) throw new Error(error)
    const slots = freeSlots({ agents, caps, soft, slotView })
    const line = stopLine(input, slots, deps.now())
    if (line) {
      const log = join(state, 'lead-stops.csv')
      appendFileSync(log, (existsSync(log) ? '' : 'time,result,free,used,limit\n') + line)
      if (input.stop_hook_active && existsSync(join(state, 'control', 'stop-ping')))
        deps.notify(
          `The lead stopped twice with ${slots.free} of ${slots.limit} implementation slot(s) free. Its reasons are in lead.md.`,
          'Wishem: lead idle with free slots',
        )
    }
    const out = decide(input, slots)
    if (out) appendFault(state, { hook: 'lead-slot-hook', kind: 'stop', reason: out.reason, now: deps.now() })
    return out
  } catch (error) {
    try {
      const message = String(error?.message ?? error).replaceAll(/\s+/g, ' ')
      appendFileSync(
        join(state, 'control', 'hook-errors.log'),
        `${deps.now().toISOString()} lead-slot-hook: ${message}\n`,
      )
    } catch {}
    return null
  }
}

if (isMain(import.meta.url)) {
  let input = null
  try {
    input = JSON.parse(readFileSync(0, 'utf8'))
  } catch (error) {
    try {
      appendFileSync(
        join(STATE_DIR, 'control', 'hook-errors.log'),
        `${new Date().toISOString()} lead-slot-hook: ${String(error?.message ?? error).replaceAll(/\s+/g, ' ')}\n`,
      )
    } catch {}
  }
  const out = input ? await hook(input) : null
  if (out) process.stdout.write(JSON.stringify(out))
}
