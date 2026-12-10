// Starts resource-log.mjs again when a state folder that has a resource log has no logger process.
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, closeSync, existsSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'

// WISHEM_LOGGER_SCRIPT sets the script that the hook starts. Only a test sets it.
const script = () => process.env.WISHEM_LOGGER_SCRIPT ?? join(import.meta.dirname, 'resource-log.mjs')

export const LOGGER_PATTERN = '/resource-log\\.mjs( |$)'

const loggerRuns = () => spawnSync('pgrep', ['-f', LOGGER_PATTERN], { stdio: 'ignore' }).status === 0

const startLogger = (outFile) => {
  const fd = openSync(outFile, 'a')
  const child = spawn(process.execPath, [script()], { detached: true, stdio: ['ignore', fd, fd] })
  child.unref()
  closeSync(fd)
}

/** Returns the note line when it started the logger, else the empty text. */
export const ensureLogger = ({ stateDir = STATE_DIR, running = loggerRuns, start = startLogger } = {}) => {
  try {
    if (!existsSync(join(stateDir, 'resources.csv')) || running()) return ''
    const out = join(stateDir, 'resource-log.out')
    appendFileSync(out, `${new Date().toISOString()} resource-log started again by the hook\n`)
    start(out)
    return 'RESOURCE LOG started again: no logger ran. See resource-log.out for the reason of the last stop.'
  } catch {
    return ''
  }
}
