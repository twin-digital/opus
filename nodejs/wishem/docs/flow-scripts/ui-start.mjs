// Usage: node ui-start.mjs
// The check before a UI start: refuses when `caps.uiRuns` or more `wishem-playwright*` containers run, or when the
// last row of `docker-host.csv` of the state folder has a `mem_pct` above 75. `check-change.mjs` and `ui-sweep.mjs` call it.
// Exit code: 0 when a UI run can start, 1 when it is refused.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { uiContainers } from './capacity.mjs'
import { limitsFile, loadLimits } from './limits.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const DOCKER_HOST_MEM_PCT = 75

/** Returns `{ pct }` of the last row of `docker-host.csv`, or `{ why }` when no current value exists. */
const hostMemory = (file, now, maxAgeMinutes) => {
  if (!existsSync(file)) return { why: 'no docker-host.csv' }
  const lines = readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
  const header = lines[0]?.split(',') ?? []
  const cells = lines.length > 1 ? lines.at(-1).split(',') : []
  const field = (name) => cells[header.indexOf(name)]?.trim()
  const ageMs = now - Date.parse(field('time') ?? '')
  const pct = field('mem_pct') ? Number(field('mem_pct')) : Number.NaN
  if (!Number.isFinite(ageMs) || !Number.isFinite(pct)) return { why: 'docker-host.csv has no valid row' }
  if (ageMs > maxAgeMinutes * 60_000)
    return { why: `the last row of docker-host.csv is ${Math.floor(ageMs / 60_000)} min old` }
  return { pct }
}

/**
 * Returns `{ ok, reason?, warning? }`. `reason` is the cause of a refusal. `warning` is one line when the memory of
 * the Docker host is not known: that alone does not refuse. An unknown container count refuses.
 */
export const uiStartCheck = ({ stateDir = STATE_DIR, now = Date.now(), ...given } = {}) => {
  const containers = 'containers' in given ? given.containers : uiContainers()
  const { caps, stops } = loadLimits(limitsFile(stateDir)).limits
  const host = hostMemory(join(stateDir, 'docker-host.csv'), now, stops.maxLogAgeMinutes)
  const reason =
    containers === undefined ? 'docker gives no count of the wishem-playwright containers'
    : containers >= caps.uiRuns ? `${containers} wishem-playwright containers run, uiRuns ${caps.uiRuns}`
    : host.pct > DOCKER_HOST_MEM_PCT ?
      `the memory of the Docker host is ${host.pct} %, above ${DOCKER_HOST_MEM_PCT} % (docker-host.csv)`
    : undefined
  return {
    ok: reason === undefined,
    ...(reason === undefined ? {} : { reason }),
    ...(host.why === undefined ?
      {}
    : { warning: `UI START warning: ${host.why}; the memory of the Docker host is not checked` }),
  }
}

if (isMain(import.meta.url)) {
  const { ok, reason, warning } = uiStartCheck()
  if (warning !== undefined) console.log(warning)
  console.log(ok ? 'UI START yes' : `UI START refused: ${reason}`)
  process.exitCode = ok ? 0 : 1
}
