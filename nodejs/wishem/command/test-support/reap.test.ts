// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const REAP = join(import.meta.dirname, 'reap.ts')
// The owner prints its line in less than 1 s. The reaper polls once each second.
const HOLD_MS = 15_000
const REAP_MS = 20_000
const TEST_MS = 60_000

const isAlive = (group: number) => {
  try {
    process.kill(-group, 0)
    return true
  } catch {
    return false
  }
}

describe('reapWhenParentDies', () => {
  let owner: ChildProcess | undefined
  let group: number | undefined

  afterEach(() => {
    owner?.kill('SIGKILL')
    if (group !== undefined) {
      try {
        process.kill(-group, 'SIGKILL')
      } catch {
        // The group ended.
      }
    }
  })

  it('kills the process group when the owner dies by SIGKILL', { timeout: TEST_MS }, async () => {
    const script = `
      import { spawn } from 'node:child_process'
      import { reapWhenParentDies } from ${JSON.stringify(REAP)}
      const sleeper = spawn('sleep', ['300'], { detached: true, stdio: 'ignore' })
      reapWhenParentDies(sleeper.pid)
      console.log('group ' + sleeper.pid)
      setInterval(() => undefined, 1000)
    `
    const started = spawn(process.execPath, ['--input-type=module', '-e', script], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    owner = started
    group = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('no group line'))
      }, HOLD_MS)
      started.stdout.on('data', (chunk: Buffer) => {
        const match = /group (\d+)/.exec(chunk.toString())
        if (match?.[1] !== undefined) {
          clearTimeout(timer)
          resolve(Number(match[1]))
        }
      })
    })
    expect(isAlive(group)).toBe(true)

    const reaped: number = group
    started.kill('SIGKILL')
    // The assertion of the result reports a passed time limit.
    await vi
      .waitFor(
        () => {
          if (isAlive(reaped)) {
            throw new Error('not yet')
          }
        },
        { timeout: REAP_MS, interval: 100 },
      )
      .catch(() => undefined)
    expect(isAlive(group)).toBe(false)
  })
})
