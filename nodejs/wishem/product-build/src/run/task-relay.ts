import type { ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { startTaskProcess } from '@thrashplay/wishem-construct-manager/task-process'
import type { SecretReader } from '@thrashplay/wishem-construct-manager/task-process'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import type { TaskRequest } from '@thrashplay/wishem-update'

export interface TaskRelayOptions {
  /**
   * The build folder.
   */
  root: string
  /**
   * The flags of the task process: the flags of the construct process.
   */
  execArgv: readonly string[]
  /**
   * The limit of the answer of the construct process to a message of bytes, in milliseconds.
   */
  answerMs?: number
  /**
   * Gets each line of the task process.
   */
  onLine?: (line: string) => void
  /**
   * Reads the values of the declared secrets of a task. With no reader, a task that declares a secret fails.
   */
  readSecrets?: SecretReader
}

export interface TaskRelay {
  /**
   * Kills the task process and rejects each open request of bytes. Gives the same promise on each call.
   */
  close(): Promise<void>
}

interface Pending {
  resolve: (answer: { hash?: string; base64?: string }) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

const DEFAULT_ANSWER_MS = 10_000

const objectOf = (message: unknown): Record<string, unknown> =>
  (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>

/**
 * Runs the tasks of the construct process in a task process (`construct.mjs --tasks`). The task process starts at the
 * first task. It passes `task-run` and `task-stop` of the construct process to the task process, and `task-progress`
 * and `task-done` back. A put or a get of bytes goes to the construct process as `task-bytes-put` or `task-bytes-get`.
 */
export const relayTasks = (construct: ChildProcess, options: TaskRelayOptions): TaskRelay => {
  const answerMs = options.answerMs ?? DEFAULT_ANSWER_MS
  const aborts = new Map<number, AbortController>()
  const pending = new Map<number, Pending>()
  let next = 0
  let closing: Promise<void> | undefined

  const post = (message: object): void => {
    if (construct.connected) {
      construct.send(message, () => undefined)
    }
  }

  const take = (request: number): Pending | undefined => {
    const entry = pending.get(request)
    if (entry !== undefined) {
      pending.delete(request)
      clearTimeout(entry.timer)
    }
    return entry
  }

  const ask = (message: object): Promise<{ hash?: string; base64?: string }> =>
    new Promise((resolve, reject) => {
      next += 1
      const request = next
      const timer = setTimeout(() => {
        take(request)?.reject(new Error(`The construct did not answer in ${String(answerMs)} ms.`))
      }, answerMs)
      pending.set(request, { resolve, reject, timer })
      post({ ...message, request })
    })

  const bytes: TaskBytes = {
    put: async (data, mediaType) => {
      const { hash } = await ask({ t: 'task-bytes-put', base64: Buffer.from(data).toString('base64'), mediaType })
      if (hash === undefined) {
        throw new Error('The put gave no hash.')
      }
      return hash
    },
    get: async (hash) => {
      const { base64 } = await ask({ t: 'task-bytes-get', hash })
      return base64 === undefined ? undefined : new Uint8Array(Buffer.from(base64, 'base64'))
    },
  }

  const tasks = startTaskProcess({
    entry: join(options.root, 'construct.mjs'),
    args: ['--tasks'],
    execArgv: options.execArgv,
    bytes: () => Promise.resolve(bytes),
    ...(options.onLine === undefined ? {} : { onLine: options.onLine }),
    ...(options.readSecrets === undefined ? {} : { readSecrets: options.readSecrets }),
  })

  const run = (task: number, request: TaskRequest): void => {
    const controller = new AbortController()
    aborts.set(task, controller)
    void tasks
      .execute(request, controller.signal, (message) => {
        post({ t: 'task-progress', task, message })
      })
      .then((outcome) => {
        aborts.delete(task)
        post({ t: 'task-done', task, outcome })
      })
  }

  const onMessage = (message: unknown): void => {
    const item = objectOf(message)
    if (item.t === 'task-run' && typeof item.task === 'number') {
      run(item.task, item.request as TaskRequest)
    } else if (item.t === 'task-stop' && typeof item.task === 'number') {
      aborts.get(item.task)?.abort()
    } else if (item.t === 'task-bytes-answer' && typeof item.request === 'number') {
      const entry = take(item.request)
      if (typeof item.error === 'string') {
        entry?.reject(new Error(item.error))
      } else {
        entry?.resolve({
          ...(typeof item.hash === 'string' ? { hash: item.hash } : {}),
          ...(typeof item.base64 === 'string' ? { base64: item.base64 } : {}),
        })
      }
    }
  }
  construct.on('message', onMessage)

  return {
    close: () => {
      closing ??= (async () => {
        construct.off('message', onMessage)
        for (const request of [...pending.keys()]) {
          take(request)?.reject(new Error('The construct ended.'))
        }
        aborts.clear()
        await tasks.close()
      })()
      return closing
    },
  }
}
