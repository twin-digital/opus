// The slot record as counts: `capacity(limits, claims)` is the one function that gives the held and free slots.
// A claim is an agent that a `dispatched` event opened and no `returned` event closed (work-fold.mjs).
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'
import { claimVerdict, logFacts } from './claim-check.mjs'
import { loadFolded, NO_EVENT_GRACE_MS } from './work-fold.mjs'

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
 * `facts(id)` gives the log facts of an agent. `current` is the current session of the lead, or `undefined`.
 */
export const liveClaims = (claims, { now = Date.now(), facts = logFacts, current } = {}) =>
  claims.filter((claim) => {
    const young = now - Date.parse(claim.since) <= NO_EVENT_GRACE_MS
    const mine = claim.id && !young ? facts(claim.id) : undefined
    return claimVerdict(claim, { facts: mine, current, openClaims: claims, now }).verdict !== 'release'
  })

/** Returns the open claims of the event files in `dir` (`<state folder>/work`). */
export const openClaims = (dir = join(STATE_DIR, 'work')) => loadFolded(dir).state.agents

/** Returns the current session of the lead (the `leadSession` of the fold), or `undefined`. */
export const currentSession = (dir = join(STATE_DIR, 'work')) => loadFolded(dir).state.leadSession ?? undefined
