// The state of a drain and the ownership of its issues (design: openspec change 2101-lead-handover, D3).
// Each function reads the drain file at each call. `drainStatus` returns `null` with no drain file.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { capacity, liveClaims, openClaims } from './capacity.mjs'
import { logFacts } from './claim-check.mjs'
import { processMatches, readDrain, readLeadPids, readStat, transcriptFile } from './drain-lib.mjs'

const IDLE_MS = 20 * 60_000
const CHAIN = 50

/** True when the parent chain of `pid` in `proc` has `root`. */
const descends = (proc, pid, root) => {
  let at = pid
  for (let step = 0; step < CHAIN; step++) {
    const stat = readStat(proc, at)
    if (!stat || !(stat.ppid > 0)) return false
    if (stat.ppid === root) return true
    at = stat.ppid
  }
  return false
}

/** Returns the issues of each `land.mjs <pr> --issue <n>...` process that descends from `rootPid`. */
export const landRuns = (proc, rootPid) => {
  const issues = []
  let pids = []
  try {
    pids = readdirSync(proc).filter((name) => /^\d+$/.test(name))
  } catch {}
  for (const name of pids) {
    let args = []
    try {
      args = readFileSync(join(proc, name, 'cmdline'), 'utf8').split('\0')
    } catch {
      continue
    }
    const script = args.findIndex((arg) => /(^|\/)land\.mjs$/.test(arg))
    const flag = args.indexOf('--issue')
    if (script < 0 || flag < script || !descends(proc, Number(name), rootPid)) continue
    for (let at = flag + 1; at < args.length && /^\d+$/.test(args[at]); at++) issues.push(Number(args[at]))
  }
  return issues
}

const idleMs = (session, now) => {
  try {
    return now - statSync(transcriptFile(session)).mtimeMs
  } catch {
    return Infinity
  }
}

/**
 * Returns `null` with no drain file, else `{ drain, state, claims, lands }`. `claims` are the live claims of the drain
 * session. The first state that fits applies: `dead`, `done`, `past-limit`, `active`. `claims` and `facts` replace the
 * open claims and the log reader in a test. Throws on a drain file that is not valid JSON.
 */
export const drainStatus = ({ now = Date.now(), proc = '/proc', claims, facts = logFacts, current } = {}) => {
  const drain = readDrain()
  if (!drain) return null
  const record = readLeadPids()[drain.session]
  const alive = processMatches(proc, record)
  const claimList = claims ?? openClaims()
  const mine = liveClaims(claimList, { now, facts, current: current ?? [drain.session] }).filter(
    (claim) => claim.session === drain.session,
  )
  const lands = alive ? landRuns(proc, record.pid) : []
  let state = 'active'
  if (!alive) state = 'dead'
  else if (mine.length === 0 && lands.length === 0 && idleMs(drain.session, now) > IDLE_MS) state = 'done'
  else if (now > Date.parse(drain.until)) state = 'past-limit'
  return { drain, state, claims: mine, lands }
}

/** True when the rules of a drain apply: the state is `active` or `past-limit`. */
export const applies = (status) => Boolean(status) && ['active', 'past-limit'].includes(status.state)

/** Returns the issues of the claims and the land runs of the outgoing lead, when the drain applies. */
export const ownedIssues = (status) =>
  applies(status) ? [...new Set([...status.claims.map((claim) => claim.issue), ...status.lands])] : []

/** Returns the held counts `{ implementation, fable, total }` of the claims of the outgoing lead, when the drain applies. */
export const outgoingCounts = (status, limits) => {
  if (!applies(status)) return { implementation: 0, fable: 0, total: 0 }
  const held = capacity(limits, status.claims)
  return { implementation: held.implementation.held, fable: held.fable.held, total: held.total.held }
}
