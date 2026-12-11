import { describe, expect, it, vi } from 'vitest'
import { defaultRunner } from './index.js'

const TEST_TIMEOUT_MS = 30_000
const HANG = 'console.log(process.pid); setInterval(() => undefined, 1000)'

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const waitDead = async (pid: number): Promise<boolean> => {
  try {
    await vi.waitFor(
      () => {
        if (isAlive(pid)) {
          throw new Error('alive')
        }
      },
      { timeout: 5_000, interval: 50 },
    )
    return true
  } catch {
    return false
  }
}

describe('defaultRunner', () => {
  it(
    'kills a child that runs past its time limit and gives code 124',
    async () => {
      const result = await defaultRunner('node', ['-e', HANG], { cwd: process.cwd(), timeoutMs: 1_000 })
      expect(result.code).toBe(124)
      expect(result.stderr).toContain('timed out')
      expect(await waitDead(Number(result.stdout.trim()))).toBe(true)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'kills a child when the signal aborts',
    async () => {
      const controller = new AbortController()
      setTimeout(() => {
        controller.abort()
      }, 1_000)
      const result = await defaultRunner('node', ['-e', HANG], {
        cwd: process.cwd(),
        signal: controller.signal,
        timeoutMs: 20_000,
      })
      expect(result.code).not.toBe(0)
      expect(await waitDead(Number(result.stdout.trim()))).toBe(true)
    },
    TEST_TIMEOUT_MS,
  )
})
