import { spawn } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { alive, untilGone } from './bytes-guide.js'

const EXIT_DELAY_MS = 400
const LATE_EXIT = `process.on('SIGTERM', () => setTimeout(() => process.exit(0), ${String(EXIT_DELAY_MS)}));setInterval(() => undefined, 1000)`

describe('untilGone', () => {
  const pids: number[] = []

  afterEach(() => {
    for (const pid of pids.splice(0)) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // the process ended
      }
    }
  })

  /**
   * Starts a process that the test gets no exit event for.
   */
  const detached = (script: string) => {
    const child = spawn(process.execPath, ['-e', script], { detached: true, stdio: 'ignore' })
    child.unref()
    const pid = child.pid ?? 0
    pids.push(pid)
    return pid
  }

  const handlerReady = () => new Promise((resolve) => setTimeout(resolve, 300))

  it('waits for a process that ends late', async () => {
    const pid = detached(LATE_EXIT)
    await handlerReady()
    process.kill(pid, 'SIGTERM')
    expect(alive(pid)).toBe(true)
    await untilGone(pid)
    expect(alive(pid)).toBe(false)
  })

  it('fails when the process stays alive', async () => {
    const pid = detached('setInterval(() => undefined, 1000)')
    await handlerReady()
    await expect(untilGone(pid, 300)).rejects.toThrow(`the process ${String(pid)} stays`)
  })
})
