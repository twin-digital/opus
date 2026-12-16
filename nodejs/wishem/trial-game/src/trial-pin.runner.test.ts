import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { defaultRunner } from './index.js'

const TEST_TIMEOUT_MS = 30_000
const START_DELAY_MS = 1_500
const TIMEOUT_LIMIT_MS = 4 * START_DELAY_MS
const PID_WAIT_MS = 10_000
const DEAD_WAIT_MS = 5_000

// A child that prints its pid after a start delay, then runs until killed.
const hang = (pidFile?: string): string =>
  `setTimeout(() => {
    ${pidFile === undefined ? '' : `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))`}
    console.log(process.pid)
    setInterval(() => undefined, 1000)
  }, ${String(START_DELAY_MS)})`

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const parsePid = (text: string): number => {
  const pid = Number(text.trim())
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error(`the child gave no pid: "${text}"`)
  }
  return pid
}

const waitDead = async (pid: number): Promise<boolean> => {
  try {
    await vi.waitFor(
      () => {
        if (isAlive(pid)) {
          throw new Error('alive')
        }
      },
      { timeout: DEAD_WAIT_MS, interval: 50 },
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
      const result = await defaultRunner('node', ['-e', hang()], { cwd: process.cwd(), timeoutMs: TIMEOUT_LIMIT_MS })
      expect(result.code).toBe(124)
      expect(result.stderr).toContain('timed out')
      expect(await waitDead(parsePid(result.stdout))).toBe(true)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'kills a child when the signal aborts',
    async () => {
      const dir = await mkdtemp(join(tmpdir(), 'runner-test-'))
      const pidFile = join(dir, 'pid')
      const controller = new AbortController()
      try {
        const running = defaultRunner('node', ['-e', hang(pidFile)], {
          cwd: process.cwd(),
          signal: controller.signal,
          timeoutMs: TEST_TIMEOUT_MS,
        })
        const pid = await vi.waitFor(async () => parsePid(await readFile(pidFile, 'utf8')), {
          timeout: PID_WAIT_MS,
          interval: 50,
        })
        controller.abort()
        const result = await running
        expect(result.code).not.toBe(0)
        expect(await waitDead(pid)).toBe(true)
      } finally {
        controller.abort()
        await rm(dir, { recursive: true, force: true })
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives SIGTERM on an abort so that the command ends its own process group',
    async () => {
      const dir = await mkdtemp(join(tmpdir(), 'runner-test-'))
      const pidFile = join(dir, 'pids')
      const controller = new AbortController()
      // The parent starts a detached grandchild and forwards SIGTERM to the group of the grandchild.
      const parent = `
        const { spawn } = require('node:child_process')
        const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'], { detached: true, stdio: 'ignore' })
        process.on('SIGTERM', () => {
          process.kill(-grandchild.pid, 'SIGTERM')
          process.exit(143)
        })
        require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, process.pid + ' ' + grandchild.pid)
        setInterval(() => undefined, 1000)`
      let pids: number[] = []
      try {
        const running = defaultRunner('node', ['-e', parent], {
          cwd: process.cwd(),
          signal: controller.signal,
          timeoutMs: TEST_TIMEOUT_MS,
        })
        pids = await vi.waitFor(async () => (await readFile(pidFile, 'utf8')).split(' ').map(parsePid), {
          timeout: PID_WAIT_MS,
          interval: 50,
        })
        controller.abort()
        const result = await running
        expect(result.code).toBe(143)
        expect(pids).toHaveLength(2)
        for (const pid of pids) {
          expect(await waitDead(pid)).toBe(true)
        }
      } finally {
        controller.abort()
        for (const pid of pids) {
          try {
            process.kill(pid, 'SIGKILL')
          } catch {
            // Already ended.
          }
        }
        await rm(dir, { recursive: true, force: true })
      }
    },
    TEST_TIMEOUT_MS,
  )
})
