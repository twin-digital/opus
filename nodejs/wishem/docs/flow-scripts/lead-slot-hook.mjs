#!/usr/bin/env node
// Stop hook of the lead session: it blocks a stop while a due item is overdue by more than its interval and has no `due.mjs start` record (each stop, also after a block). It blocks the first turn end while an implementation slot under the soft cap is free and caps.total has room.
// A sublead that ended holds its slot while one of its subagents runs. After the no-start lines, a first turn end passes until the slot count or the released work changes (lead-no-start.json).
// Usage: node lead-slot-hook.mjs < hook-input.json. A stop after a block (stop_hook_active) passes only with a fresh no-start line for each released milestone.
// Each stop with a free slot goes to lead-stops.csv: blocked, lines-missing (at most 2 after a block), passed-no-lines (bound reached), or passed.
// Each block adds one row (class stop) to hook-faults.csv. The reason ends with the brief head.
// A passed stop sends a Pushover notice through notify.mjs only while the file control/stop-ping exists.
// It does nothing while the last pace check is above pace.slotDownAbove.
// A fault of the hook or of the line check never blocks: it goes to control/hook-errors.log. The file control/hook-off or control/hold makes it do nothing.
// It loads tools/agents-lib.mjs of the state folder at run time.
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { briefHead } from './brief-head.mjs'
import { applies, drainCard, drainStatus } from './drain-status.mjs'
import { endedSession, readDrain, writeDrain } from './drain-lib.mjs'
import { appendFault } from './hook-faults.mjs'
import { isMain } from './main-guard.mjs'
import { NO_START_LINE, noStartBlock } from './sheet-lib.mjs'
import { STATE_DIR } from './state-dir.mjs'

/** A sublead that waits for its subagents shows as ended; it counts as running while one of them is not ended. */
const withWaiting = (agents) =>
  agents?.map((agent) =>
    (
      agent.role === 'sublead' &&
      agent.status === 'ended' &&
      agents.some((child) => child.parent === agent.id && child.status !== 'ended')
    ) ?
      { ...agent, status: 'running' }
    : agent,
  )

/**
 * The free implementation slots: `{ free, limit, used }`, or null when no cap is known.
 * The total of caps.total (implementer, Fable, and other agents) limits `free`.
 */
export const freeSlots = ({ agents, caps, soft, slotView }) => {
  const hard = caps?.implementers ?? null,
    low = soft?.implementers ?? null
  const limit = hard != null && low != null ? Math.min(hard, low) : (low ?? hard)
  if (limit == null) return null
  const view = slotView(withWaiting(agents))
  const used = view.work.length
  const inTotal = [...view.work, ...(view.fable ?? []), ...(view.other ?? [])].reduce(
    (n, agent) => n + 1 + (agent.children?.length ?? 0),
    0,
  )
  const room = caps?.total != null ? Math.max(0, caps.total - inTotal) : Infinity
  return { free: Math.min(Math.max(0, limit - used), room), limit, used }
}

/** The issue of the milestone `[WSH] Token use`. Its agents count only in the milestone slot. */
const MILESTONE_ISSUE = 1072

/**
 * The counts of the running agents, by the library of the state folder: `{ implementation, fable, total, milestone }`.
 * The agents of #1072 count only in `milestone`. A sublead that ended counts while a child runs. A child counts in `total`.
 */
export const runningCounts = ({ agents, slotView }) => {
  const live = withWaiting(agents) ?? []
  const isMilestone = (agent) => agent.issues?.includes(MILESTONE_ISSUE)
  const view = slotView(live.filter((agent) => !isMilestone(agent)))
  const slot = slotView(live.filter(isMilestone))
  const inTotal = [...view.work, ...(view.fable ?? []), ...(view.other ?? [])].reduce(
    (n, agent) => n + 1 + (agent.children?.length ?? 0),
    0,
  )
  return {
    implementation: view.work.length,
    fable: (view.fable ?? []).length,
    total: inTotal,
    milestone: slot.work.length + (slot.fable ?? []).length + (slot.other ?? []).length,
  }
}

/** The lead-stops.csv line of one stop; result is blocked, passed, lines-missing, or passed-no-lines. Null when no slot is free. */
export const stopLine = (result, slots, now = new Date()) =>
  !slots || slots.free === 0 ? null : `${now.toISOString()},${result},${slots.free},${slots.used},${slots.limit}\n`

/** The most lines-missing blocks after one block. */
const MAX_LINE_BLOCKS = 2

const SHEET_SCRIPT = new URL('./sheet.mjs', import.meta.url).pathname

/** The newest time of each milestone in the no-start lines of a lead sheet. A short time after `now` is of the day before. */
export const lineTimes = (text, now) => {
  const times = new Map()
  for (const line of String(text ?? '').split('\n')) {
    const match = NO_START_LINE.exec(line)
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
  const after = rows.slice(at + 1)
  return {
    time,
    linesMissing: after.filter((row) => row[1] === 'lines-missing').length,
    answered: after.some((row) => row[1] === 'passed'),
  }
}

/** The released milestones that are not paused and have no line that is not before the minute of the block, in the order of released. */
export const missingLines = ({ released, times, block, paused = [] }) => {
  const from = Math.floor(block.getTime() / 60_000) * 60_000
  return released.filter((number) => !paused.includes(number) && !(times.get(number)?.getTime() >= from))
}

/** True when the last pace check is above pace.slotDownAbove: the lead throttles on purpose. */
export const throttled = (soft, pace) =>
  soft?.unitsPerHour != null && pace?.slotDownAbove != null && soft.unitsPerHour > pace.slotDownAbove

/** The hook output for one stop: a block object, or null to let the turn end. lines: { missing, block, linesMissing } or null (no check). */
export const decide = (input, slots, lines = null) => {
  if (!slots || slots.free === 0) return null
  if (input?.stop_hook_active) {
    if (!lines || lines.missing.length === 0 || lines.linesMissing >= MAX_LINE_BLOCKS) return null
    const minute = new Date(Math.floor(lines.block.getTime() / 60_000) * 60_000).toISOString().slice(11, 16)
    return {
      decision: 'block',
      reason:
        `No-start lines are missing in lead.md for ${lines.missing.map((number) => `M${number}`).join(', ')} ` +
        `(not older than ${minute}Z of the block). Dispatch work into a free slot, or run ` +
        `\`node ${SHEET_SCRIPT} no-start ${lines.missing.map((number) => `${number} "<reason>"`).join(' ')}\`; ` +
        'then end the turn. Do not edit these lines by hand.',
    }
  }
  return {
    decision: 'block',
    reason:
      `${slots.free} implementation slot(s) are free (${slots.used} of ${slots.limit} in use; soft cap of pace-log.csv). ` +
      'Dispatch work into each free slot now. The dispatch hook runs the check with the line `Check:` of the brief. ' +
      'Choose the work by R-037. If no work can start, ' +
      `run \`node ${SHEET_SCRIPT} no-start <number> "<reason>" [<number> "<reason>"]...\` with each released milestone that is not paused, ` +
      'in the order of control/milestones.json; then end the turn. Do not edit these lines by hand.' +
      `\nA valid brief head:\n${briefHead()}`,
  }
}

/** The block for the due items that block a stop (`blocks` of `dueStatus`), or null when none does. */
export const dueBlock = (items) => {
  const late = (items ?? []).filter((item) => item.blocks)
  if (late.length === 0) return null
  const names = late.map((item) => `${item.id} (${item.file})`).join(', ')
  return {
    decision: 'block',
    reason:
      `A due item is overdue by more than its interval and has no start record: ${names}. ` +
      'Run `node <flow-scripts>/due.mjs start <id>`, do the item in the words of its file, then run `due.mjs done <id>`. Then end the turn.',
  }
}

const NO_START_STATE = 'lead-no-start.json'

/** The released work of control/milestones.json: the released milestones and the paused ones. */
const releasedWork = (state) => {
  const { released, paused } = JSON.parse(readFileSync(join(state, 'control', 'milestones.json'), 'utf8'))
  if (!Array.isArray(released)) throw new Error('control/milestones.json has no array released')
  return { released, paused: Object.keys(paused ?? {}).map(Number) }
}

/** The text that changes with the slot count or the released work. */
const signature = ({ free, used, limit }, work) => JSON.stringify({ free, used, limit, ...work })

/** True while the slot count and the released work are those of the answered no-start lines. A change removes the record. */
const noStartHolds = (state, now, slots) => {
  const file = join(state, NO_START_STATE)
  if (!slots || !existsSync(file)) return false
  try {
    if (readFileSync(file, 'utf8') === signature(slots, releasedWork(state))) return true
    rmSync(file)
  } catch (error) {
    logError(state, now, error)
  }
  return false
}

/** The line check of a stop after a block, or null with one error line when a file is bad. */
const checkLines = (state, now) => {
  try {
    const text = readFileSync(join(state, 'lead.md'), 'utf8')
    const work = releasedWork(state)
    const block = lastBlock(readFileSync(join(state, 'lead-stops.csv'), 'utf8'))
    if (!block) throw new Error('lead-stops.csv has no blocked row')
    const missing = missingLines({
      released: work.released,
      paused: work.paused,
      times: lineTimes(noStartBlock(text), now),
      block: block.time,
    })
    return { missing, block: block.time, linesMissing: block.linesMissing, answered: block.answered, work }
  } catch (error) {
    logError(state, now, error)
    return null
  }
}

const logError = (state, now, error) => {
  try {
    const message = String(error?.message ?? error).replaceAll(/\s+/g, ' ')
    appendFileSync(join(state, 'control', 'hook-errors.log'), `${now.toISOString()} lead-slot-hook: ${message}\n`)
  } catch {}
}

/** The default dependencies: the state folder, the library of the state folder, the clock, and the notice. */
export const defaultDeps = (state = STATE_DIR) => ({
  state,
  lib: () => import(pathToFileURL(join(state, 'tools', 'agents-lib.mjs')).href),
  now: () => new Date(),
  due: async (at) => (await import('./control-lib.mjs')).dueStatus(at.getTime()),
  notify: (text, title) =>
    spawn(process.execPath, [join(state, 'notify.mjs'), text, title], { detached: true, stdio: 'ignore' }).unref(),
})

/**
 * The drain step of one stop (D7). Returns `undefined` when no drain rule applies, else the output: the card for the first
 * stop of the drain session, `null` after it.
 */
const drainStep = (input) => {
  const proc = process.env.WISHEM_PROC_DIR ?? '/proc'
  const status = drainStatus({ proc })
  if (!status && input?.session_id !== undefined && input.session_id === endedSession({ proc })) return null
  if (!applies(status) || input?.session_id !== status.drain.session) return undefined
  if (status.drain.cardGiven) return null
  writeDrain({ ...readDrain(), cardGiven: new Date().toISOString() })
  return { decision: 'block', reason: drainCard() }
}

/** Does the steps of one stop. Returns the output object or null. A fault goes to control/hook-errors.log. */
export const hook = async (input, deps = defaultDeps()) => {
  const { state } = deps
  try {
    if (['hook-off', 'hold'].some((name) => existsSync(join(state, 'control', name)))) return null
    const drained = drainStep(input)
    if (drained !== undefined) return drained
    const overdue = dueBlock(await deps.due?.(deps.now()))
    if (overdue) {
      appendFault(state, { hook: 'lead-slot-hook', kind: 'stop', reason: overdue.reason, now: deps.now() })
      return overdue
    }
    const { caps, pace } = JSON.parse(readFileSync(join(state, 'control', 'limits.json'), 'utf8'))
    const { scanAgents, slotView, softCaps } = await deps.lib()
    const soft = softCaps()
    if (throttled(soft, pace)) return null
    const { agents, error } = scanAgents()
    if (error) throw new Error(error)
    const slots = freeSlots({ agents, caps, soft, slotView })
    const holds = noStartHolds(state, deps.now(), slots)
    const lines = input?.stop_hook_active && slots && slots.free > 0 ? checkLines(state, deps.now()) : null
    const out = holds ? null : decide(input, slots, lines)
    // Only the first pass after a block answers it.
    if (lines && lines.missing.length === 0 && !lines.answered)
      writeFileSync(join(state, NO_START_STATE), signature(slots, lines.work))
    const result =
      out ?
        input?.stop_hook_active ?
          'lines-missing'
        : 'blocked'
      : lines?.missing.length && !holds ? 'passed-no-lines'
      : 'passed'
    const line = stopLine(result, slots, deps.now())
    if (line) {
      const log = join(state, 'lead-stops.csv')
      appendFileSync(log, (existsSync(log) ? '' : 'time,result,free,used,limit\n') + line)
      if (!out && input.stop_hook_active && existsSync(join(state, 'control', 'stop-ping')))
        deps.notify(
          `The lead stopped twice with ${slots.free} of ${slots.limit} implementation slot(s) free. Its reasons are in lead.md.`,
          'Wishem: lead idle with free slots',
        )
    }
    if (out) appendFault(state, { hook: 'lead-slot-hook', kind: 'stop', reason: out.reason, now: deps.now() })
    return out
  } catch (error) {
    logError(state, deps.now(), error)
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
