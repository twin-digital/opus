import { fork } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { recordingLimitTimer } from './limit-timer-support.js'
import { checkProductScripts } from './node.js'

vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:child_process')>()
  return { ...original, fork: vi.fn(original.fork) }
})

const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

const SIDECAR = JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } })
const CODE = "export default { 'time/advance': () => undefined }\n"

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits until the process is gone. The test gets no exit event of a process that is not its child, so the wait polls.
 * Rejects after `ms`.
 */
const untilGone = async (pid: number, ms = 4000): Promise<void> => {
  await vi.waitFor(
    () => {
      if (alive(pid)) {
        throw new Error(`The process ${String(pid)} was not gone in ${String(ms)} ms.`)
      }
    },
    { timeout: ms, interval: 20 },
  )
}

/**
 * Rejects when the check does not end in 21 seconds.
 */
const within = async <T>(promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('The check did not end in 21 seconds.'))
        }, 21000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

describe('checkProductScripts', () => {
  const folders: string[] = []
  const pids: number[] = []

  const write = async (files: Record<string, string>) => {
    const folder = await mkdtemp(join(tmpdir(), 'wishem-check-scripts-'))
    folders.push(folder)
    for (const [name, text] of Object.entries(files)) {
      await writeFile(join(folder, name), text)
    }
    return folder
  }

  afterEach(async () => {
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    for (const folder of folders.splice(0)) {
      await rm(folder, { recursive: true, force: true })
    }
  })

  it('gives ok and the count for the sample scripts', { timeout: 30000 }, async () => {
    expect(await within(checkProductScripts(SAMPLE_SCRIPTS))).toEqual({ ok: true, count: 2 })
  })

  it('gives the reason scripts for a sidecar with no prop map', { timeout: 30000 }, async () => {
    const folder = await write({
      'Thing.script.json': JSON.stringify({ componentType: COUNTER_TYPE }),
      'Thing.ts': CODE,
    })
    const result = await within(checkProductScripts(folder))
    expect(result).toMatchObject({ ok: false, reason: 'scripts' })
    expect(result.ok ? '' : result.message).toContain('Thing.script.json')
  })

  it('gives the reason scripts for a folder that does not exist', { timeout: 30000 }, async () => {
    const folder = await write({})
    const result = await within(checkProductScripts(join(folder, 'missing')))
    expect(result).toMatchObject({ ok: false, reason: 'scripts' })
  })

  it(
    'gives the reason load for a code file that does not end, in less than 15 seconds, and leaves no process',
    {
      timeout: 30000,
    },
    async () => {
      const folder = await write({
        'Thing.script.json': SIDECAR,
        'Thing.ts': 'console.log(`pid ${process.pid}`)\nawait new Promise(() => undefined)\nexport default {}\n',
      })
      const timer = recordingLimitTimer()
      let pid = 0
      let printed: () => void = () => undefined
      const reached = new Promise<void>((resolve) => {
        printed = resolve
      })
      const checking = within(
        checkProductScripts(folder, {
          limitTimer: timer,
          onLine: (line) => {
            if (line.startsWith('pid ')) {
              pid = Number(line.slice(4))
              pids.push(pid)
              printed()
            }
          },
        }),
      )
      await within(reached)
      await within(timer.pending(5000))
      timer.fire(5000)
      const result = await checking
      expect(timer.calls).toEqual([20000, 5000])
      expect(result).toEqual({ ok: false, reason: 'load', message: 'The check did not end in 5 seconds.' })
      expect(pid).toBeGreaterThan(0)
      await untilGone(pid)
    },
  )

  it('applies answerMs to a child process that loads a code file', { timeout: 30000 }, async () => {
    const folder = await write({
      'Thing.script.json': SIDECAR,
      'Thing.ts': 'await new Promise(() => undefined)\nexport default {}\n',
    })
    expect(await within(checkProductScripts(folder, { answerMs: 1000 }))).toEqual({
      ok: false,
      reason: 'load',
      message: 'The check did not end in 1 second.',
    })
  })

  it(
    'gives each output line of the child to onLine, from a process that is not the test',
    {
      timeout: 30000,
    },
    async () => {
      const folder = await write({
        'Thing.script.json': SIDECAR,
        'Thing.ts': `console.log(\`pid \${process.pid}\`)\n${CODE}`,
      })
      const lines: string[] = []
      const result = await within(checkProductScripts(folder, { onLine: (line) => lines.push(line) }))
      expect(result).toEqual({ ok: true, count: 1 })
      const pid = Number(lines[0]?.slice(4))
      expect(lines[0]).toMatch(/^pid \d+$/)
      expect(pid).not.toBe(process.pid)
    },
  )

  describe('with a signal', () => {
    const STOPPED = { ok: false, reason: 'load', message: 'The check was stopped.' }

    it(
      'stops a child that loops at load, in less than 2 seconds, and leaves no process',
      { timeout: 30000 },
      async () => {
        const folder = await write({
          'Thing.script.json': SIDECAR,
          'Thing.ts': 'console.log(`pid ${process.pid}`)\nwhile (true) {}\n',
        })
        let pid = 0
        const controller = new AbortController()
        let aborted = 0
        // Hold point: abort when the child prints its pid, so the child has loaded the script.
        const result = await within(
          checkProductScripts(folder, {
            signal: controller.signal,
            onLine: (line) => {
              if (line.startsWith('pid ')) {
                pid = Number(line.slice(4))
                pids.push(pid)
                aborted = Date.now()
                controller.abort()
              }
            },
          }),
        )
        expect(aborted).toBeGreaterThan(0)
        expect(Date.now() - aborted).toBeLessThan(2000)
        expect(result).toEqual(STOPPED)
        expect(pid).toBeGreaterThan(0)
        await untilGone(pid)
      },
    )

    it('gives the same result and forks no child for a signal that aborted before the call', async () => {
      const folder = await write({
        'Thing.script.json': SIDECAR,
        'Thing.ts': `console.log('loaded')\n${CODE}`,
      })
      const lines: string[] = []
      vi.mocked(fork).mockClear()
      const result = await within(
        checkProductScripts(folder, { signal: AbortSignal.abort(), onLine: (line) => lines.push(line) }),
      )
      expect(result).toEqual(STOPPED)
      expect(lines).toEqual([])
      expect(fork).not.toHaveBeenCalled()
    })

    it('gives the result of a check with no signal for a signal that does not abort', { timeout: 30000 }, async () => {
      const controller = new AbortController()
      expect(await within(checkProductScripts(SAMPLE_SCRIPTS, { signal: controller.signal }))).toEqual({
        ok: true,
        count: 2,
      })
    })
  })
})
