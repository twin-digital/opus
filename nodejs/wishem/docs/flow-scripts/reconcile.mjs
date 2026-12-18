// The reconcile: one pass that makes the open claims of the work state true to the agent logs.
// It reopens a released claim that shows life, and it releases a claim that the claim check names (claim-check.mjs).
// It writes `dispatched` (reopen) and `returned` events with `by: "reconcile"`. The caller folds the events again.
import { claimFacts, claimVerdict } from './claim-check.mjs'

const REOPEN_FIELDS = ['issue', 'milestone', 'slot', 'parent', 'session', 'role', 'model', 'tool_use_id']

/** Returns the reason to open the released claim again, or `null`. */
const reopenWhy = (released, state, facts) => {
  const since = Date.parse(released.at)
  const childOf = (claim) => (claim.parent ?? state.parents?.[claim.id]) === released.id
  const children = [...state.agents, ...state.released].filter((claim) => claim.id !== released.id && childOf(claim))
  if (children.some((child) => Date.parse(child.since) >= since)) return 'child event'
  if (state.released.some((child) => childOf(child) && child.by !== 'reconcile' && Date.parse(child.at) >= since))
    return 'child event'
  if (released.why !== 'other session') {
    const log = facts(released.id)
    if (log.found && !log.ended && log.mtimeMs > since) return 'log grew'
  }
  return null
}

/**
 * Reopens, then releases. `state` is the folded state. `facts(id)` gives the log facts of an agent, `append(fields)`
 * writes one event line. `drain` is the drain session during a lead handover. The claims of the drain session stay, as
 * the claims of the lead session stay. Returns `{ released, reopened, unread, error }`: the claims that this pass
 * released or reopened, the claims that stay with an unreadable log, and the message of the first fault of `append`,
 * or `null`. A fault of one `append` does not stop the pass.
 */
export const reconcile = (state, { now = Date.now(), facts, append, drain }) => {
  const reopened = []
  const released = []
  const unread = []
  let error = null
  const write = (fields) => {
    try {
      append(fields)
      return true
    } catch (fault) {
      error ??= String(fault.message).split('\n')[0]
      return false
    }
  }
  for (const entry of state.released) {
    if (!entry.id) continue
    const why = reopenWhy(entry, state, facts)
    if (why === null) continue
    const fields = Object.fromEntries(
      REOPEN_FIELDS.filter((key) => entry[key] !== null && entry[key] !== undefined).map((key) => [key, entry[key]]),
    )
    if (write({ ev: 'dispatched', ...fields, agent: entry.id, why, by: 'reconcile' })) reopened.push(entry)
  }
  const current = drain === undefined ? (state.leadSession ?? undefined) : [state.leadSession, drain].filter(Boolean)
  for (const claim of state.agents) {
    if (!claim.id && !claim.tool_use_id) continue
    const { verdict, why } = claimVerdict(claim, {
      ...claimFacts(claim, { facts, openClaims: state.agents, now }),
      current,
      openClaims: state.agents,
      now,
    })
    if (verdict === 'unread') unread.push(claim)
    if (verdict !== 'release') continue
    const ids = claim.id ? { agent: claim.id } : { tool_use_id: claim.tool_use_id }
    if (write({ ev: 'returned', ...ids, why, by: 'reconcile' })) released.push(claim)
  }
  return { released, reopened, unread, error }
}
