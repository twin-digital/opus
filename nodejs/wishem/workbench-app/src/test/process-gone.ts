import { vi } from 'vitest'
import { readFileSync } from 'node:fs'

/**
 * True when the process exists and is not a zombie.
 * A zombie has ended and waits for the parent to read its exit.
 */
export const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${String(pid)}/stat`, 'utf8'))
  } catch {
    return false
  }
}

/**
 * Resolves when the process is gone.
 * The test gets no exit event for a process that is not its child, so the function polls it.
 * The wait fails when the process is still there after `ms`.
 */
export const untilGone = async (pid: number, ms = 20_000): Promise<void> => {
  await vi.waitFor(
    () => {
      if (alive(pid)) {
        throw new Error(`timeout: the process ${String(pid)} stays`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}
