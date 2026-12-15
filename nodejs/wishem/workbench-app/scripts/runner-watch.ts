// Stops an e2e server whose test runner ended. `e2e-server.ts` calls `watchRunner`.

const POLL_MS = 1000
const EXIT_MS = 10_000

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * When the process `pid` ends, sends SIGTERM to this process, and exits after `exitMs` more milliseconds (default 10
 * seconds). With no `pid` (0 or `NaN`), it does nothing. The watch does not keep this process alive.
 */
export const watchRunner = (pid: number, exitMs = EXIT_MS) => {
  if (!(pid > 0)) {
    return
  }
  const timer = setInterval(() => {
    if (isAlive(pid)) {
      return
    }
    clearInterval(timer)
    // The pipes of the output have no reader now.
    process.stdout.on('error', () => undefined)
    process.stderr.on('error', () => undefined)
    setTimeout(() => process.exit(1), exitMs).unref()
    process.kill(process.pid, 'SIGTERM')
  }, POLL_MS)
  timer.unref()
}
