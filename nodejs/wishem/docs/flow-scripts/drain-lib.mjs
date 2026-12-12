// The drain file and the process record of a lead handover (design: openspec change 2101-lead-handover, D1, D2, D4).
// `control/drain.json` names the outgoing session. `control/lead-pids.json` names the `claude` process of each lead session.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { CONTROL, writeAtomic } from './control-lib.mjs'

export const DRAIN_FILE = join(CONTROL, 'drain.json')
export const LEAD_PIDS_FILE = join(CONTROL, 'lead-pids.json')
const KEEP = 20
const STEPS = 10

/** Returns the drain object, or `null` when no file exists. Throws on bad JSON. */
export const readDrain = () => (existsSync(DRAIN_FILE) ? JSON.parse(readFileSync(DRAIN_FILE, 'utf8')) : null)

/** Writes the drain file. `null` removes it. */
export const writeDrain = (drain) => {
  if (drain === null) return rmSync(DRAIN_FILE, { force: true })
  mkdirSync(CONTROL, { recursive: true })
  writeAtomic(DRAIN_FILE, `${JSON.stringify(drain, null, 2)}\n`)
}

/** Returns `{ name, ppid, started }` of `<proc>/<pid>/stat`, or `null`. The fields after the last `)` are the numbered ones. */
export const readStat = (proc, pid) => {
  try {
    const text = readFileSync(join(proc, String(pid), 'stat'), 'utf8')
    const open = text.indexOf('(')
    const close = text.lastIndexOf(')')
    if (open < 0 || close < open) return null
    const fields = text
      .slice(close + 1)
      .trim()
      .split(/\s+/)
    return { name: text.slice(open + 1, close), ppid: Number(fields[1]), started: fields[19] }
  } catch {
    return null
  }
}

/** Goes up the parent chain from `start` (at most 10 steps) to the first `claude` process. Returns `{ pid, started }` or `null`. */
export const claudeProcess = (proc, start) => {
  let pid = start
  for (let step = 0; step < STEPS; step++) {
    const stat = readStat(proc, pid)
    if (!stat) return null
    if (stat.name === 'claude') return { pid, started: stat.started }
    if (!(stat.ppid > 0)) return null
    pid = stat.ppid
  }
  return null
}

/** Returns the record of `lead-pids.json`: `{ [session]: { pid, started, at } }`. */
export const readLeadPids = () => {
  try {
    return JSON.parse(readFileSync(LEAD_PIDS_FILE, 'utf8'))
  } catch {
    return {}
  }
}

/** Records the `claude` process of `session`. Keeps the 20 newest sessions. Keeps the record of the drain session. */
export const recordLeadPid = (session, { proc = '/proc', start = process.ppid, now = Date.now() } = {}) => {
  const found = claudeProcess(proc, start)
  if (!found) return
  let drain = null
  try {
    drain = readDrain()
  } catch {}
  const records = readLeadPids()
  if (drain?.session === session && records[session]) return
  records[session] = { ...found, at: new Date(now).toISOString() }
  const newest = Object.entries(records)
    .sort(([, a], [, b]) => String(b.at).localeCompare(String(a.at)))
    .slice(0, KEEP)
  mkdirSync(CONTROL, { recursive: true })
  writeAtomic(LEAD_PIDS_FILE, `${JSON.stringify(Object.fromEntries(newest), null, 2)}\n`)
}

/** True when `<proc>/<pid>/stat` exists and its start time is `record.started`. */
export const processMatches = (proc, record) =>
  Boolean(record) && String(readStat(proc, record.pid)?.started) === String(record.started)

/** Returns the session of the drain file when its process record matches, else `undefined`. A bad drain file gives `undefined`. */
export const drainSession = ({ proc = '/proc' } = {}) => {
  try {
    const drain = readDrain()
    return drain && processMatches(proc, readLeadPids()[drain.session]) ? drain.session : undefined
  } catch {
    return undefined
  }
}

/** Returns the session of the newest file in `control/drain-done` while its process record matches, else `undefined`. */
export const endedSession = ({ proc = '/proc' } = {}) => {
  try {
    const dir = join(CONTROL, 'drain-done')
    const newest = readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .at(-1)
    if (newest === undefined) return undefined
    const { session } = JSON.parse(readFileSync(join(dir, newest), 'utf8'))
    return processMatches(proc, readLeadPids()[session]) ? session : undefined
  } catch {
    return undefined
  }
}

/** Returns the transcript file of a session (`WISHEM_PROJECTS_DIR` as in `claim-check.mjs`). */
export const transcriptFile = (session) =>
  join(process.env.WISHEM_PROJECTS_DIR ?? join(homedir(), '.claude', 'projects'), '-workspace-opus', `${session}.jsonl`)
