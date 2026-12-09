// The slot record as counts: `capacity(limits, claims)` is the one function that gives the held and free slots.
// A claim is an agent that a `dispatched` event opened and no `returned` event closed (work-fold.mjs).
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'
import { LOST_MS, loadFolded, NO_EVENT_GRACE_MS, transcriptMs } from './work-fold.mjs'

// The cap of each slot kind. The total counts each claim but the milestone slot (#1072).
const KINDS = [
  ['implementation', 'implementers'],
  ['fable', 'fableSlots'],
  ['milestone', 'milestoneSlot'],
  ['total', 'total'],
]

/**
 * Returns `{ implementation, fable, milestone, total }`. Each entry is `{ held, free, cap, claims }`.
 * A claim with no slot counts only in the total.
 */
export const capacity = (limits, claims) =>
  Object.fromEntries(
    KINDS.map(([kind, capName]) => {
      const mine = claims.filter((claim) => (kind === 'total' ? claim.slot !== 'milestone' : claim.slot === kind))
      const cap = limits.caps[capName]
      return [kind, { held: mine.length, free: Math.max(0, cap - mine.length), cap, claims: mine }]
    }),
  )

/**
 * Drops the phantom claims: one stat of the transcript for each claim that is older than 10 minutes and has an agent id.
 * A claim stays when its transcript changed in the last 2 hours. A claim with no agent id stays.
 */
export const liveClaims = (claims, { now = Date.now(), transcript = transcriptMs } = {}) =>
  claims.filter((claim) => {
    if (!claim.id || now - Date.parse(claim.since) <= NO_EVENT_GRACE_MS) return true
    const seen = transcript(claim.id)
    return seen !== undefined && now - seen <= LOST_MS
  })

/** Returns the open claims of the event files in `dir` (`<state folder>/work`). */
export const openClaims = (dir = join(STATE_DIR, 'work')) => loadFolded(dir).state.agents
