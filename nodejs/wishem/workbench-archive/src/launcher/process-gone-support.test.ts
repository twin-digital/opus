import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { isRunning, killTrees, untilGone } from './process-gone-support.js'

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

/**
 * Starts a parent with a child, and gives both pids.
 */
const startTree = async (detached: boolean) => {
  const source = [
    "const { spawn } = require('node:child_process')",
    "const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' })",
    'console.log(child.pid)',
    'setTimeout(() => {}, 60000)',
  ].join('\n')
  const parent = spawn(process.execPath, ['-e', source], { detached, stdio: ['ignore', 'pipe', 'ignore'] })
  const child = await new Promise<number>((resolve) => {
    parent.stdout.once('data', (chunk: Buffer) => {
      resolve(Number(chunk.toString()))
    })
  })
  return { parent: parent.pid as number, child }
}

describe('killTrees', () => {
  it.each([true, false])('ends the root and its child (own group: %s)', async (detached) => {
    const { parent, child } = await startTree(detached)
    try {
      await killTrees([parent])
      expect(await isRunning(parent)).toBe(false)
      expect(await isRunning(child)).toBe(false)
    } finally {
      for (const pid of [parent, child]) {
        if (await isRunning(pid)) {
          process.kill(pid, 'SIGKILL')
        }
      }
    }
  })

  it('accepts a root that is gone', async () => {
    const pid = startDetached()
    process.kill(pid, 'SIGKILL')
    await untilGone(pid)
    await expect(killTrees([pid])).resolves.toBeUndefined()
  })
})
