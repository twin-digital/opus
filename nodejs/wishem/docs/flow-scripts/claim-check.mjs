// The claim check: the facts of the log of one agent, and the verdict of one claim.
// A claim is an open agent of the work state (work-fold.mjs). `claimVerdict` is a pure function.
// `logFacts` is the one reader of the disk. `capacity.mjs` and `reconcile.mjs` use both.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { NO_EVENT_GRACE_MS } from './work-fold.mjs'

const TAIL_BYTES = 64 * 1024

/** Finds `agent-<id>.jsonl` under `<root>/<project>/<session>/subagents`. Returns `{ file, session }` or `undefined`. */
const findLog = (id, root) => {
  if (!id || !existsSync(root)) return undefined
  for (const project of readdirSync(root)) {
    let sessions = []
    try {
      sessions = readdirSync(join(root, project))
    } catch {}
    for (const session of sessions) {
      const file = join(root, project, session, 'subagents', `agent-${id}.jsonl`)
      if (existsSync(file)) return { file, session }
    }
  }
  return undefined
}

/** The last `stop_reason` of the complete lines of `text`, or `undefined`. `partial` drops the first line. */
const lastStop = (text, partial) => {
  const lines = text.split('\n')
  if (partial) lines.shift()
  for (const line of lines.reverse()) {
    if (!line.includes('"stop_reason"')) continue
    try {
      const stop = JSON.parse(line)?.message?.stop_reason
      if (typeof stop === 'string') return stop
    } catch {}
  }
  return undefined
}

const readTail = (file, size) => {
  const length = Math.min(size, TAIL_BYTES)
  const buffer = Buffer.alloc(length)
  const fd = openSync(file, 'r')
  try {
    readSync(fd, buffer, 0, length, size - length)
  } finally {
    closeSync(fd)
  }
  return buffer.toString('utf8')
}

/**
 * The facts of the log of agent `id`: `{ found, session, mtimeMs, ended, unread }`.
 * `ended` is true when the last line with a `stop_reason` has `end_turn`. A read error, or a file with no
 * such line, gives `unread: true`. The read starts with the last 64 KB and goes on to the full file.
 */
export const logFacts = (id, root = process.env.WISHEM_PROJECTS_DIR ?? join(homedir(), '.claude', 'projects')) => {
  const log = findLog(id, root)
  if (!log) return { found: false, session: null, mtimeMs: null, ended: false, unread: false }
  const facts = { found: true, session: log.session, mtimeMs: null, ended: false, unread: true }
  try {
    const { size, mtimeMs } = statSync(log.file)
    facts.mtimeMs = mtimeMs
    let stop = lastStop(readTail(log.file, size), size > TAIL_BYTES)
    if (stop === undefined && size > TAIL_BYTES) stop = lastStop(readFileSync(log.file, 'utf8'), false)
    if (stop !== undefined) {
      facts.ended = stop === 'end_turn'
      facts.unread = false
    }
  } catch {}
  return facts
}

/**
 * The log facts that `claimVerdict` needs for a claim: `{ facts, parentFacts }`. A claim of 10 minutes or less needs none.
 * A claim with an id needs its own log, a claim with no id and an open parent needs the log of the parent.
 */
export const claimFacts = (claim, { facts, openClaims, now }) => {
  if (now - Date.parse(claim.since) <= NO_EVENT_GRACE_MS) return {}
  if (claim.id) return { facts: facts(claim.id) }
  if (claim.parent && openClaims.some((other) => other.id === claim.parent)) return { parentFacts: facts(claim.parent) }
  return {}
}

/**
 * The verdict of one claim: `{ verdict: 'live' | 'unread' | 'release', why }`. The first rule that fits applies:
 * 1. an age of 10 minutes or less: live. 2. an open child claim: live. 3. a session that is not the current
 * session: release. 4. no agent id: with a parent that is an open claim, the verdict of the log of the parent
 * (live, unread, or release `no log`); with no open parent, release `no log`. 5. no log: release. 6. an unread log:
 * unread (the claim stays). 7. an ended log: release. 8. live.
 * `facts` are the log facts of the claim, `parentFacts` the log facts of its parent, `current` is the current session
 * (a text, or a list of texts during a drain), `openClaims` are all open claims.
 */
export const claimVerdict = (claim, { facts, parentFacts, current, openClaims = [], now = Date.now() }) => {
  const result = (verdict, why = null) => ({ verdict, why })
  if (now - Date.parse(claim.since) <= NO_EVENT_GRACE_MS) return result('live')
  if (claim.id && openClaims.some((other) => other.parent === claim.id)) return result('live')
  const session = claim.session ?? facts?.session
  const sessions = [current].flat().filter(Boolean)
  if (session && sessions.length > 0 && !sessions.includes(session)) return result('release', 'other session')
  if (!claim.id) {
    if (!claim.parent || !openClaims.some((other) => other.id === claim.parent)) return result('release', 'no log')
    if (!parentFacts?.found || parentFacts.ended) return result('release', 'no log')
    return result(parentFacts.unread ? 'unread' : 'live')
  }
  if (!facts?.found) return result('release', 'no log')
  if (facts.unread) return result('unread')
  if (facts.ended) return result('release', 'log ended')
  return result('live')
}
