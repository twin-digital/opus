import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { isRunning, untilGone } from './process-gone-support.js'

/**
 * Starts a process in its own group; the test gets no exit event for it.
 */
const startDetached = () => {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { detached: true, stdio: 'ignore' })
  child.unref()
  return child.pid as number
}

describe('untilGone', () => {
  it('waits for a process that ends after the first check', async () => {
    const pid = startDetached()
    setTimeout(() => {
      process.kill(pid, 'SIGKILL')
    }, 300)
    expect(await isRunning(pid)).toBe(true)
    await untilGone(pid)
    expect(await isRunning(pid)).toBe(false)
  })

  it('fails with the last state when the process stays', async () => {
    const pid = startDetached()
    try {
      await expect(untilGone(pid, 200)).rejects.toThrow(/still running after 200 ms/)
    } finally {
      process.kill(pid, 'SIGKILL')
    }
  })
})
