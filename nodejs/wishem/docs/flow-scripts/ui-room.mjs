// Usage: node ui-room.mjs check [--own <name>]...
// The room check before a UI start: the running `wishem-playwright-*` containers against `caps.uiRuns`, and `mem_pct` of
// the newest row of `docker-host.csv` of the state folder against `stops.dockerMemPct`. `--own` names a container of the
// caller, which does not count. Exit code: 0 room, 75 no room, 2 usage.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { join } from 'node:path'
import { limitsFile, loadLimits } from './limits.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const PREFIX = 'wishem-playwright-'
export const ROOM_EXIT = 75
const DOCKER_TIMEOUT_MS = 30_000
const USAGE = 'usage: node ui-room.mjs check [--own <name>]...'

/** Returns `{ memPct?, value?, time?, reason? }` of the newest row of the text of `docker-host.csv`. */
const newestRow = (csv, maxAgeMinutes, now) => {
  const [header = '', ...rows] = (csv ?? '').split('\n').filter((line) => line.trim() !== '')
  if (rows.length === 0) return { reason: 'docker-host.csv has no row' }
  const names = header.trim().split(',')
  const cells = rows.at(-1).trim().split(',')
  const field = (name) => cells[names.indexOf(name)] ?? ''
  const time = field('time')
  const value = field('mem_pct')
  const age = now - Date.parse(time)
  if (!(age <= maxAgeMinutes * 60_000))
    return {
      reason: `the newest row of docker-host.csv is ${Math.floor(age / 60_000)} min old (limit ${maxAgeMinutes})`,
    }
  const memPct = value === '' ? Number.NaN : Number(value)
  if (!Number.isFinite(memPct)) return { reason: 'the newest row of docker-host.csv has no mem_pct' }
  return { memPct, value, time }
}

/**
 * Returns `{ ok, reasons, count, memPct, line }`. `names` holds the names of the running containers, or the `Error` of
 * `docker ps`. `csv` is the text of `docker-host.csv`, or `undefined` for a missing file.
 */
export const uiRoom = ({ names, csv, limits, now, own = [] }) => {
  const { caps, stops } = limits
  const reasons = []
  let count
  if (names instanceof Error) reasons.push(`docker ps failed: ${names.message}`)
  else {
    count = names.filter((name) => name.startsWith(PREFIX) && !own.includes(name)).length
    if (count >= caps.uiRuns) reasons.push(`${count} Playwright containers run (cap ${caps.uiRuns})`)
  }
  const { memPct, value, time, reason } = newestRow(csv, stops.maxLogAgeMinutes, now)
  if (reason !== undefined) reasons.push(reason)
  else if (memPct > stops.dockerMemPct)
    reasons.push(`docker host mem_pct ${value} above ${stops.dockerMemPct} at ${time}`)
  const ok = reasons.length === 0
  const line =
    ok ?
      `UI-ROOM yes: ${count} Playwright containers (cap ${caps.uiRuns}), mem_pct ${value} (limit ${stops.dockerMemPct})`
    : `UI-ROOM no: ${reasons.join('; ')}`
  return { ok, reasons, count, memPct, line }
}

const containerNames = () => {
  const options = { encoding: 'utf8', timeout: DOCKER_TIMEOUT_MS }
  const { error, status, signal, stdout, stderr } = spawnSync('docker', ['ps', '--format', '{{.Names}}'], options)
  if (error === undefined && status === 0) return stdout.split('\n').filter((name) => name !== '')
  return new Error(stderr?.trim().split('\n')[0] || error?.message.split('\n')[0] || `exit code ${status ?? signal}`)
}

const readText = (file) => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
}

/** Reads docker, `docker-host.csv`, and `limits.json`, and returns the result of `uiRoom`. It writes nothing. */
export const checkRoom = ({ own = [], stateDir = STATE_DIR, now = Date.now() } = {}) =>
  uiRoom({
    names: containerNames(),
    csv: readText(join(stateDir, 'docker-host.csv')),
    limits: loadLimits(limitsFile(stateDir)).limits,
    now,
    own,
  })

/** The name of the browser container of a package folder, as `browser-server.ts` gives it. */
export const browserContainer = (packageDir) =>
  `${PREFIX}${createHash('sha1').update(`${hostname()}:${packageDir}`).digest('hex').slice(0, 8)}`

const usage = (message) => {
  console.error(message)
  process.exit(2)
}

if (isMain(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2)
  if (command !== 'check') usage(USAGE)
  const own = []
  for (let i = 0; i < args.length; i += 2) {
    if (args[i] !== '--own') usage(USAGE)
    if (args[i + 1] === undefined || args[i + 1].startsWith('--')) usage('ui-room: --own needs a container name')
    own.push(args[i + 1])
  }
  const { ok, line } = checkRoom({ own })
  console.log(line)
  process.exitCode = ok ? 0 : ROOM_EXIT
}
