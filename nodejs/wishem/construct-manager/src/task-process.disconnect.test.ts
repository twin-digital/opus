import type { ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import type { TaskOutcome } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { untilNone } from './script-host/host-test-support.js'
import { copyTaskScripts, requestOf, within } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const forked = vi.hoisted(() => ({ children: [] as ChildProcess[] }))

vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:child_process')>()
  return {
    ...original,
    fork: (...args: Parameters<typeof original.fork>) => {
      const child = original.fork(...args)
      forked.children.push(child)
      return child
    },
  }
})

/**
 * The limit of one wait: at least 3 times its expected time of less than 667 ms.
 */
const WAIT_MS = 2000
/**
 * The limit of the wait for no process.
 */
const NONE_MS = 9000
/**
 * The limit of the close in the clean-up.
 */
const CLEAN_MS = 3000
/**
 * Above the sum of the limits of each test.
 */
const TEST_MS = 30_000

/**
 * An entry that stays alive and sends the progress `up` at the message `run`.
 */
const HOLD_ENTRY = `setInterval(() => undefined, 1000)
process.on('message', (message) => {
  if (message.t === 'run') {
    process.send({ t: 'progress', task: message.task, message: 'up' })
  }
})
`

/**
 * An entry that sends the progress `up` at the message `run`. At the message `go` it writes the lines `first` and `last`, and exits in the callback of the write.
 */
const LAST_ENTRY = `process.on('message', (message) => {
  if (message.t === 'run') {
    process.send({ t: 'progress', task: message.task, message: 'up' })
  }
  if (message.t === 'go') {
    process.stdout.write('first\\nlast\\n', () => process.exit(0))
  }
})
`

const bytes = (): Promise<TaskBytes> =>
  Promise.resolve({ put: () => Promise.resolve('hash'), get: () => Promise.resolve(undefined) })

describe('a task process after a disconnect of its IPC channel', () => {
  const folders: string[] = []
  const tasks: TaskProcess[] = []

  afterEach(async () => {
    for (const child of forked.children) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL')
      }
    }
    forked.children.length = 0
    for (const task of tasks.splice(0)) {
      await within(task.close(), CLEAN_MS).catch(() => undefined)
    }
    for (const folder of folders.splice(0)) {
      await untilNone(folder, NONE_MS)
      rmSync(folder, { recursive: true, force: true })
    }
  }, 30_000)

  const setup = async (source: string, onLine: (line: string) => void = () => undefined) => {
    const folder = copyTaskScripts()
    folders.push(folder)
    const entry = join(folder, 'entry.mjs')
    writeFileSync(entry, source)
    const task = startTaskProcess({ folder, entry, execArgv: [], bytes, onLine })
    tasks.push(task)
    const request = await requestOf(folder, 'echo')
    return { folder, task, request }
  }

  /**
   * Starts a task and waits for its progress `up`. It prints the time of the wait.
   */
  const executeUp = async (task: TaskProcess, request: Awaited<ReturnType<typeof setup>>['request']) => {
    let up!: () => void
    const reached = new Promise<void>((resolve) => {
      up = resolve
    })
    const begin = performance.now()
    const outcome = task.execute(request, new AbortController().signal, (message) => {
      if (message === 'up') {
        up()
      }
    })
    await within(reached, WAIT_MS)
    console.info(`wait for up: ${Math.round(performance.now() - begin)} ms`)
    return { outcome }
  }

  it(
    'fails the open task and starts a new task process after a disconnect and a kill',
    async () => {
      const { task, request } = await setup(HOLD_ENTRY)
      const { outcome } = await executeUp(task, request)
      const [child] = forked.children
      child.disconnect()
      child.kill('SIGKILL')
      expect(await within(outcome, WAIT_MS)).toEqual({ error: 'The task process ended (SIGKILL).' })
      const { outcome: second } = await executeUp(task, request)
      expect(forked.children).toHaveLength(2)
      expect(forked.children[1].pid).not.toBe(child.pid)
      await within(task.close(), WAIT_MS)
      await within(second, WAIT_MS)
    },
    TEST_MS,
  )

  it(
    'closes the task process after a disconnect',
    async () => {
      const { folder, task, request } = await setup(HOLD_ENTRY)
      const { outcome } = await executeUp(task, request)
      forked.children[0].disconnect()
      await within(task.close(), WAIT_MS)
      expect(await within(outcome, WAIT_MS)).toEqual({ error: 'The task process ended (SIGKILL).' })
      expect(await untilNone(folder, NONE_MS)).toEqual([])
    },
    TEST_MS,
  )

  it(
    'gives the last output line before the end of the task',
    async () => {
      const lines: string[] = []
      const { task, request } = await setup(LAST_ENTRY, (line) => lines.push(line))
      let up!: () => void
      const reached = new Promise<void>((resolve) => {
        up = resolve
      })
      const outcome = task.execute(request, new AbortController().signal, (message) => {
        if (message === 'up') {
          up()
        }
      })
      let lastAtEnd: string | undefined
      void outcome.then(() => {
        lastAtEnd = lines.at(-1)
      })
      await within(reached, WAIT_MS)
      const [child] = forked.children
      // The stop of the read keeps the output in the pipe until the child has exited.
      const handle = (child.stdout as unknown as { _handle: { readStart: () => number; readStop: () => number } })
        ._handle
      handle.readStop()
      child.send({ t: 'go' })
      await within(once(child, 'exit'), WAIT_MS)
      handle.readStart()
      const result: TaskOutcome = await within(outcome, WAIT_MS)
      expect(result).toEqual({ error: 'The task process ended (0).' })
      expect(lastAtEnd).toBe('last')
    },
    TEST_MS,
  )
})
