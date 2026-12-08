// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const HELD_LINE = 'wishem: the start is held'
const LINE_LIMIT_MS = 20000
const EXIT_LIMIT_MS = 20000

/**
 * Rejects when the promise does not settle within the limit.
 */
const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

describe('a terminate signal that arrives during the start of the script', () => {
  const children: ChildProcess[] = []

  afterEach(() => {
    for (const child of children.splice(0)) {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, 'SIGKILL')
        }
      } catch {
        // The group is already gone.
      }
    }
  })

  it.each(['SIGTERM', 'SIGINT'] as const)('ends with exit code 0 for %s', { timeout: 60000 }, async (signal) => {
    const child = spawn('node', [script, '--port', '0'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
      env: { ...process.env, WISHEM_TEST_HOLD_START: '1' },
    })
    children.push(child)
    let text = ''
    const held = new Promise<void>((resolve, reject) => {
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (text.includes(HELD_LINE)) {
          resolve()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('close', () => {
        reject(new Error(`the script ended before the hold:\n${text}`))
      })
    })
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    await within(held, LINE_LIMIT_MS, () => `the hold line:\n${text}`)

    child.kill(signal)

    expect(await within(exit, EXIT_LIMIT_MS, () => `the exit:\n${text}`)).toBe(0)
  })
})
