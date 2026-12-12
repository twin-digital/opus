// Usage: node capacity.mjs
// Prints the resource verdicts in at most 8 lines (resource-verdict.mjs): the memory stop, the CPU against the gate
// limit, the `wishem-playwright*` containers against `caps.uiRuns`, and a verdict for the UI start, the gate start, and the
// agent start. Read the verdict lines. Do not read a column of `resources.csv`.
// The slot record as counts: `capacity(limits, claims)` is the one function that gives the held and free slots.
// A claim is an agent that a `dispatched` event opened and no `returned` event closed (work-fold.mjs).
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'
import { claimFacts, claimVerdict, logFacts } from './claim-check.mjs'
import { drainSession } from './drain-lib.mjs'
import { loadFolded } from './work-fold.mjs'
import { loadLimits } from './limits.mjs'
import { isMain } from './main-guard.mjs'
import { resourceReport } from './resource-verdict.mjs'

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

/** Returns the count of containers with a name that starts with `wishem-playwright`, or `undefined` when docker gives no answer. */
export const uiContainers = () => {
  const result = spawnSync('docker', ['ps', '--filter', 'name=wishem-playwright', '--format', '{{.Names}}'], {
    encoding: 'utf8',
    timeout: 10_000,
  })
  if (result.error !== undefined || result.status !== 0) return undefined
  return result.stdout.split('\n').filter((name) => name.startsWith('wishem-playwright')).length
}

if (isMain(import.meta.url)) {
  const file = join(STATE_DIR, 'resources.csv')
  const csv = existsSync(file) ? readFileSync(file, 'utf8') : undefined
  const { limits } = loadLimits()
  console.log(resourceReport({ csv, now: Date.now(), limits, containers: uiContainers() }).join('\n'))
}
