// The slot record as counts: `capacity(limits, claims)` is the one function that gives the held and free slots.
// A claim is an agent that a `dispatched` event opened and no `returned` event closed (work-fold.mjs).
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'
import { claimFacts, claimVerdict, logFacts } from './claim-check.mjs'
import { drainSession } from './drain-lib.mjs'
import { loadFolded } from './work-fold.mjs'

// The cap of each slot kind. The total counts each claim except a claim of the milestone slot (#1072).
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
 * Drops the claims that the claim check releases (claim-check.mjs). A claim with the verdict `live` or `unread` stays.
 * `facts(id)` gives the log facts of an agent. `current` is the current session of the lead, a list of sessions, or `undefined`.
 */
export const liveClaims = (claims, { now = Date.now(), facts = logFacts, current } = {}) =>
  claims.filter(
    (claim) =>
      claimVerdict(claim, {
        ...claimFacts(claim, { facts, openClaims: claims, now }),
        current,
        openClaims: claims,
        now,
      }).verdict !== 'release',
  )

/** Returns the open claims of the event files in `dir` (`<state folder>/work`). */
export const openClaims = (dir = join(STATE_DIR, 'work')) => loadFolded(dir).state.agents

/**
 * Returns the current session of the lead (the `leadSession` of the fold), or `undefined`. During a drain with a live
 * process record it returns the list `[leadSession, drainSession]` without the missing items.
 */
export const currentSession = (dir = join(STATE_DIR, 'work'), proc = process.env.WISHEM_PROC_DIR ?? '/proc') => {
  const lead = loadFolded(dir).state.leadSession ?? undefined
  const drain = drainSession({ proc })
  return drain === undefined ? lead : [lead, drain].filter((session) => session !== undefined)
}
