import { EventEmitter } from 'node:events'
import { rmSync } from 'node:fs'
import type { ChildProcess } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { relayTasks } from './launcher-tasks.js'
import type { TaskRelay } from './launcher-tasks.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { copyTaskScripts, requestOf } from './task-process-support.js'

const TEST_MS = 30_000
const WAIT_MS = 20_000

interface Sent {
  t: string
  request?: number
  outcome?: { result?: { caught: unknown } }
}

/**
 * A child with the IPC channel of the test. `until` resolves with the first sent message of the type `t`.
 */
const fakeChild = () => {
  const child = new EventEmitter() as EventEmitter & { connected: boolean; send: ChildProcess['send'] }
  const sent: Sent[] = []
  const waiting = new Map<string, ((message: Sent) => void)[]>()
  child.connected = true
  child.send = ((message: Sent, callback?: () => void) => {
    sent.push(message)
    for (const resolve of waiting.get(message.t) ?? []) {
      resolve(message)
    }
    callback?.()
    return true
  }) as ChildProcess['send']
  const until = (t: string): Promise<Sent> => {
    const found = sent.find((message) => message.t === t)
    if (found !== undefined) {
      return Promise.resolve(found)
    }
    let timer: NodeJS.Timeout | undefined
    return Promise.race([
      new Promise<Sent>((resolve) => {
        waiting.set(t, [...(waiting.get(t) ?? []), resolve])
      }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`No ${t} message in ${String(WAIT_MS)} ms.`))
        }, WAIT_MS)
      }),
    ]).finally(() => {
      clearTimeout(timer)
    })
  }
  return { child: child as unknown as ChildProcess, emit: (message: object) => child.emit('message', message), until }
}

describe('the relay of the tasks of a launcher', () => {
  const folders: string[] = []
  const relays: TaskRelay[] = []

  afterEach(async () => {
    try {
      for (const relay of relays.splice(0)) {
        await relay.close()
      }
      for (const folder of folders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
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
  }, 30_000)

  /**
   * Starts the task `put-fails`, which puts one byte string and gives the error text of the put.
   */
  const start = async (answerMs: number) => {
    const folder = copyTaskScripts()
    folders.push(folder)
    const fake = fakeChild()
    relays.push(relayTasks(fake.child, { folder, answerMs, writeBytes: () => Promise.resolve('sha256-fake') }))
    fake.emit({ t: 'task-run', task: 1, request: await requestOf(folder, 'put-fails') })
    return { fake, add: await fake.until('task-bytes-add') }
  }

  it(
    'gives the error of a refused entry to the put',
    async () => {
      const { fake, add } = await start(10_000)
      fake.emit({ t: 'task-bytes-answer', request: add.request, error: 'The hub refused the entry.' })
      expect((await fake.until('task-done')).outcome?.result).toEqual({ caught: 'The hub refused the entry.' })
    },
    TEST_MS,
  )

  it(
    'resolves the put after an answer without an error',
    async () => {
      const { fake, add } = await start(10_000)
      fake.emit({ t: 'task-bytes-answer', request: add.request })
      expect((await fake.until('task-done')).outcome?.result).toEqual({ caught: null })
    },
    TEST_MS,
  )

  it(
    'rejects the put when the construct gives no answer in answerMs',
    async () => {
      const { fake } = await start(100)
      expect((await fake.until('task-done')).outcome?.result).toEqual({
        caught: 'The construct did not answer in 100 ms.',
      })
    },
    TEST_MS,
  )

  it(
    'counts the tasks that run in the task process',
    async () => {
      const folder = copyTaskScripts()
      folders.push(folder)
      const fake = fakeChild()
      const relay = relayTasks(fake.child, {
        folder,
        answerMs: 10_000,
        writeBytes: () => Promise.resolve('sha256-fake'),
      })
      relays.push(relay)
      expect(relay.running).toBe(0)
      // The task holds at its put until the test answers.
      fake.emit({ t: 'task-run', task: 1, request: await requestOf(folder, 'put-fails') })
      const add = await fake.until('task-bytes-add')
      expect(relay.running).toBe(1)
      fake.emit({ t: 'task-bytes-answer', request: add.request })
      await fake.until('task-done')
      expect(relay.running).toBe(0)
    },
    TEST_MS,
  )
})
