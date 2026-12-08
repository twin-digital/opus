import { rmSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { copyTaskScripts, requestOf, within } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const HOOK_MS = 30_000
/**
 * Above the sum of the waits of each test: at most 2 waits of 10 s.
 */
const TEST_MS = 60_000
const KEY = 'fake-key-5f2c'
const RESULT_REFUSED = 'The guard cannot check the task result. The result is refused.'

const broken = vi.hoisted(() => ({ add: false, result: true }))

// A guard whose checks throw. `broken` sets whether `add` and `resultHolds` throw.
vi.mock('./secret-guard.js', () => {
  const fail = (): never => {
    throw new Error('The guard failed.')
  }
  return {
    createSecretGuard: () => ({
      add: () => (broken.add ? fail() : undefined),
      found: fail,
      mask: fail,
      resultHolds: () => (broken.result ? fail() : undefined),
      bytesHold: fail,
    }),
  }
})

describe('a secret guard that throws', () => {
  const processes: TaskProcess[] = []
  const folders: string[] = []

  afterEach(async () => {
    broken.add = false
    broken.result = true
    try {
      await within(Promise.all(processes.splice(0).map((task) => task.close())))
      const left = await Promise.all(folders.map((folder) => untilNone(folder, 9000)))
      expect(left.flat()).toEqual([])
    } finally {
      for (const folder of folders.splice(0)) {
        for (const pid of processesOf(folder)) {
          try {
            process.kill(pid, 'SIGKILL')
          } catch {
            // The process is gone.
          }
        }
        rmSync(folder, { recursive: true, force: true })
      }
    }
  }, HOOK_MS)

  const setup = () => {
    const folder = copyTaskScripts()
    folders.push(folder)
    const lines: string[] = []
    let calls = 0
    let onTwoLines: () => void = () => undefined
    const twoLines = new Promise<void>((resolve) => {
      onTwoLines = resolve
    })
    const task = startTaskProcess({
      folder,
      readSecrets: () => Promise.resolve({ 'fake-image': KEY }),
      bytes: () =>
        Promise.resolve({
          put: () => {
            calls += 1
            return Promise.resolve('sha256-fake-put')
          },
          get: () => {
            calls += 1
            return Promise.resolve(undefined)
          },
        }),
      onLine: (line) => {
        lines.push(line)
        if (lines.length === 2) {
          onTwoLines()
        }
      },
    })
    processes.push(task)
    const run = async (type: string, progress: (message: string) => void = () => undefined) =>
      within(
        (async () =>
          task.execute(
            await requestOf(folder, type, {}, 1, 'Keyed', ['fake-image']),
            new AbortController().signal,
            progress,
          ))(),
      )
    return { run, lines, twoLines, calls: () => calls }
  }

  it(
    'refuses a result',
    async () => {
      expect(await setup().run('upper')).toEqual({ error: RESULT_REFUSED })
    },
    TEST_MS,
  )

  it(
    'refuses an error',
    async () => {
      expect(await setup().run('throws')).toEqual({ error: RESULT_REFUSED })
    },
    TEST_MS,
  )

  it(
    'replaces a progress message',
    async () => {
      const messages: string[] = []
      await setup().run('progress', (message) => messages.push(message))
      expect(messages).toEqual(['[the guard failed]'])
    },
    TEST_MS,
  )

  it(
    'refuses a put and a get, and calls no bytes service',
    async () => {
      broken.result = false
      const { run, calls } = setup()
      expect(await run('put')).toEqual({ result: { caught: 'The guard cannot check the bytes. The put is refused.' } })
      expect(await run('get')).toEqual({ result: { caught: 'The guard cannot check the bytes. The get is refused.' } })
      expect(calls()).toBe(0)
    },
    TEST_MS,
  )

  it(
    'replaces each line of the standard output and the standard error',
    async () => {
      broken.result = false
      const { run, lines, twoLines } = setup()
      await run('log')
      await within(twoLines)
      expect(lines).toEqual(['[the guard failed]', '[the guard failed]'])
    },
    TEST_MS,
  )

  it(
    'gives the refusal and sends no run when the guard cannot take the values',
    async () => {
      broken.add = true
      broken.result = false
      const { run, lines } = setup()
      expect(await run('log')).toEqual({ error: RESULT_REFUSED })
      expect(lines).toEqual([])
    },
    TEST_MS,
  )
})
