import { spawn } from 'node:child_process'

/**
 * Runs in the reaper. Kills the group when the parent is gone, and ends when the group is gone.
 */
const REAPER_CODE = `
const [parent, group] = process.argv.slice(1).map(Number)
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}
setInterval(() => {
  if (!alive(-group)) {
    process.exit(0)
  }
  if (!alive(parent)) {
    try {
      process.kill(-group, 'SIGKILL')
    } catch {}
    process.exit(0)
  }
}, 500)
`

/**
 * Starts a detached Node.js process that watches a process group, not only its leader. It kills the group with
 * `SIGKILL` at most about 500 ms after this process ends. It ends when the group is gone.
 */
export const startGroupReaper = (pgid: number | undefined): void => {
  if (pgid === undefined) {
    return
  }
  const reaper = spawn(process.execPath, ['-e', REAPER_CODE, String(process.pid), String(pgid)], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  reaper.on('error', () => undefined)
  reaper.unref()
}
