// The slots of the snapshot: the held slots, the claims by milestone, the reconcile rate, and the slot fill log.
// `buildSlots` is a pure function of the folded state (work-fold.mjs) and the limits (limits.mjs).
// `appendFill` adds one line to `work/slot-fill.csv` for each build.
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { capacity } from './capacity.mjs'

export const RATE_ALARM = 0.1
const DAY_MS = 86_400_000
const FILL_KINDS = ['implementation', 'fable', 'milestone', 'total']
export const CSV_HEADER = ['time', ...FILL_KINDS.flatMap((kind) => [`${kind}_held`, `${kind}_cap`])].join(',')

/**
 * Returns `{ kinds, reconcile, error }`.
 * `kinds` has one entry for each of implementation, fable, milestone, and total:
 * `{ held, cap, free, freeSince, freeMin, milestones }`. `milestones` maps a milestone number (or "none") to its claims.
 * `reconcile` counts the releases of the last 24 hours: `{ released, total, rate, alarm, reopened }`.
 * `unread` lists the claims with an unreadable log. `previous` is the `slots` section of the last snapshot.
 */
export const buildSlots = ({ state, limits, limitsError = null, unread = [], previous = null, now = Date.now() }) => {
  const counts = capacity(limits, state.agents)
  const unreadKeys = new Set(unread.map((claim) => claim.id ?? claim.tool_use_id))
  const kinds = {}
  for (const kind of FILL_KINDS) {
    const { held, free, cap, claims } = counts[kind]
    const before = previous?.kinds?.[kind]
    const freeSince =
      free === 0 ? null
      : before?.freeSince && before.free > 0 ? before.freeSince
      : new Date(now).toISOString()
    const milestones = {}
    for (const claim of claims) {
      const entry = {
        id: claim.id,
        issue: claim.issue,
        role: claim.role,
        slot: claim.slot,
        parent: claim.parent,
        session: claim.session,
        since: claim.since,
        verdict: unreadKeys.has(claim.id ?? claim.tool_use_id) ? 'unread' : 'live',
      }
      ;(milestones[claim.milestone ?? 'none'] ??= []).push(entry)
    }
    kinds[kind] = {
      held,
      cap,
      free,
      freeSince,
      freeMin: freeSince === null ? null : Math.floor((now - Date.parse(freeSince)) / 60_000),
      milestones,
    }
  }
  const recent = (state.released ?? []).filter((entry) => now - Date.parse(entry.at) <= DAY_MS)
  const byReconcile = recent.filter((entry) => entry.by === 'reconcile').length
  const rate = recent.length === 0 ? 0 : byReconcile / recent.length
  const reopened = (state.reopens ?? []).filter((time) => now - Date.parse(time) <= DAY_MS).length
  return {
    kinds,
    reconcile: { released: byReconcile, total: recent.length, rate, alarm: rate > RATE_ALARM, reopened },
    error: limitsError,
  }
}

/** Returns the line of `work/slot-fill.csv` for the slots: the time, then held and cap of each kind. */
export const fillLine = (slots, now = Date.now()) =>
  [new Date(now).toISOString(), ...FILL_KINDS.flatMap((kind) => [slots.kinds[kind].held, slots.kinds[kind].cap])].join(
    ',',
  )

/** Appends one line to `slot-fill.csv` in the folder `dir`. A new file starts with the header. */
export const appendFill = (dir, slots, now = Date.now()) => {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'slot-fill.csv')
  appendFileSync(file, `${existsSync(file) ? '' : `${CSV_HEADER}\n`}${fillLine(slots, now)}\n`)
}
