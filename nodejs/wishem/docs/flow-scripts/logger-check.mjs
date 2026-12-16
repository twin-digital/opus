// Starts resource-log.mjs again when a state folder that has a resource log has no logger process.
import { spawn } from 'node:child_process'
import { appendFileSync, closeSync, existsSync, openSync, readdirSync, readFileSync, readlinkSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { DEFAULT_STATE_DIR, STATE_DIR } from './state-dir.mjs'

// WISHEM_LOGGER_SCRIPT sets the script that the hook starts. Only a test sets it.
const script = () => process.env.WISHEM_LOGGER_SCRIPT ?? join(import.meta.dirname, 'resource-log.mjs')

const readProc = (pid, name) => {
  try {
    return readFileSync(`/proc/${pid}/${name}`, 'utf8').split('\0')
  } catch {
    return []
  }
}

/** True when a process runs resource-log.mjs as its script with this state folder in its environment. */
export const loggerRuns = (stateDir = STATE_DIR) =>
  readdirSync('/proc').some((pid) => {
    if (!/^\d+$/.test(pid) || Number(pid) === process.pid) return false
    const [, file] = readProc(pid, 'cmdline')
    if (file === undefined || basename(file) !== 'resource-log.mjs') return false
    const environ = readProc(pid, 'environ')
    if (environ.length === 0) return false
    const own = environ.find((entry) => entry.startsWith('WISHEM_STATE_DIR='))
    if (own === undefined) return resolve(DEFAULT_STATE_DIR) === resolve(stateDir)
    try {
      return resolve(readlinkSync(`/proc/${pid}/cwd`), own.slice('WISHEM_STATE_DIR='.length)) === resolve(stateDir)
    } catch {
      return false
    }
  })

const startLogger = (outFile) => {
  const fd = openSync(outFile, 'a')
  const child = spawn(process.execPath, [script()], { detached: true, stdio: ['ignore', fd, fd] })
  child.unref()
  closeSync(fd)
}

/** Returns a note line when it started the logger or cannot read /proc, else the empty text. */
export const ensureLogger = ({
  stateDir = STATE_DIR,
  running = () => loggerRuns(stateDir),
  start = startLogger,
} = {}) => {
  try {
    if (!existsSync(join(stateDir, 'resources.csv')) || running()) return ''
    const out = join(stateDir, 'resource-log.out')
    appendFileSync(out, `${new Date().toISOString()} resource-log started again by the hook\n`)
    start(out)
    return 'RESOURCE LOG started again: no logger ran. See resource-log.out for the reason of the last stop.'
  } catch (error) {
    if (error.path !== '/proc') return ''
    return `RESOURCE LOG not checked: /proc cannot be read (${error.message}). The hook started no logger.`
  }
}
