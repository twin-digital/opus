import { spawn } from 'node:child_process'

/**
 * Runs in the reaper. Kills the child when the parent is gone, and ends when the child is gone.
 */
const REAPER_CODE = `
const [parent, child] = process.argv.slice(1).map(Number)
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}
setInterval(() => {
  if (!alive(child)) {
    process.exit(0)
  }
  if (!alive(parent)) {
    try {
      process.kill(child, 'SIGKILL')
    } catch {}
    process.exit(0)
  }
}, 500)
`

/**
 * Starts a detached Node.js process with no permission model. It kills the child with `SIGKILL` at most about 500 ms after
 * this process ends, also when the main thread of the child is blocked. It ends when the child ends.
 */
export const startReaper = (childPid: number | undefined): void => {
  if (childPid === undefined) {
    return
  }
  const reaper = spawn(process.execPath, ['-e', REAPER_CODE, String(process.pid), String(childPid)], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  reaper.on('error', () => undefined)
  reaper.unref()
}
