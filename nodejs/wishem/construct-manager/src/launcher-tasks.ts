import type { ChildProcess } from 'node:child_process'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import type { PackageLink } from '@thrashplay/wishem-scripts/node'
import { describeBytes } from '@thrashplay/wishem-host-nodejs/describe-bytes'
import type { BytesAddPayload, TaskOutcome, TaskRequest } from '@thrashplay/wishem-update'
import { startTaskProcess } from './task-process.js'
import type { SecretReader, TaskProcess } from './task-process.js'

export interface TaskRelayOptions {
  /**
   * The scripts folder of the product.
   */
  folder: string
  links?: readonly PackageLink[]
  /**
   * Writes the bytes to the hidden store of the product model folder and gives the hash. Default: a put rejects.
   */
  writeBytes?: (data: Uint8Array) => Promise<string>
  /**
   * Reads the bytes of a hash. Default: a get gives no bytes.
   */
  readBytes?: (hash: string) => Promise<Uint8Array | undefined>
  /**
   * Reads the values of the declared secrets of a task. The child gets no value.
   */
  readSecrets?: SecretReader
  /**
   * The limit of the answer of the construct to `task-bytes-add` in milliseconds.
   */
  answerMs: number
  /**
   * Gets each line of the task process.
   */
  onLine?: (line: string) => void
  /**
   * Called after each `task-done`.
   */
  onDone?: () => void
}

export interface TaskRelay {
  /**
   * Rejects each open put and kills the task process. Each open task ends with an error. Gives the same promise on each call.
   */
  close(): Promise<void>
  /**
   * The number of tasks that run in the task process now.
   */
  readonly running: number
}

interface Pending {
  resolve: () => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

const NO_WRITE = 'The construct gives no byte services to a task.'

const objectOf = (message: unknown): Record<string, unknown> =>
  (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>

/**
 * Runs the tasks of one product construct process in one task process. It passes `task-run` and `task-stop` of the
 * child to the task process, and `task-progress` and `task-done` back. A put writes the bytes with `writeBytes`, and
 * resolves after the child answers `task-bytes-add` with the entry. It sends no input to a workbench construct.
 */
export const relayTasks = (child: ChildProcess, options: TaskRelayOptions): TaskRelay => {
  const aborts = new Map<number, AbortController>()
  const pending = new Map<number, Pending>()
  let next = 0
  let closing: Promise<void> | undefined

  const post = (message: object): void => {
    if (child.connected) {
      child.send(message, () => undefined)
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

  const add = (payload: BytesAddPayload): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      next += 1
      const request = next
      const timer = setTimeout(() => {
        take(request)?.reject(new Error(`The construct did not answer in ${options.answerMs} ms.`))
      }, options.answerMs)
      pending.set(request, { resolve, reject, timer })
      post({ t: 'task-bytes-add', request, payload })
    })

  const bytes: TaskBytes = {
    put: async (data, mediaType) => {
      if (options.writeBytes === undefined) {
        throw new Error(NO_WRITE)
      }
      const hash = await options.writeBytes(data)
      await add({ hash, ...describeBytes(data, { mediaType }) })
      return hash
    },
    get: (hash) => (options.readBytes === undefined ? Promise.resolve(undefined) : options.readBytes(hash)),
  }

  const tasks: TaskProcess = startTaskProcess({
    folder: options.folder,
    slots: true,
    ...(options.links === undefined ? {} : { links: options.links }),
    bytes: () => Promise.resolve(bytes),
    ...(options.readSecrets === undefined ? {} : { readSecrets: options.readSecrets }),
    ...(options.onLine === undefined ? {} : { onLine: options.onLine }),
  })

  const run = (task: number, request: TaskRequest): void => {
    const controller = new AbortController()
    aborts.set(task, controller)
    void tasks
      .execute(request, controller.signal, (message) => {
        post({ t: 'task-progress', task, message })
      })
      .then((outcome: TaskOutcome) => {
        aborts.delete(task)
        post({ t: 'task-done', task, outcome })
        options.onDone?.()
      })
  }

  const onMessage = (message: unknown): void => {
    const item = objectOf(message)
    if (typeof item.task === 'number') {
      if (item.t === 'task-run') {
        run(item.task, item.request as TaskRequest)
      } else if (item.t === 'task-stop') {
        aborts.get(item.task)?.abort()
      }
    } else if (item.t === 'task-bytes-answer' && typeof item.request === 'number') {
      const entry = take(item.request)
      if (typeof item.error === 'string') {
        entry?.reject(new Error(item.error))
      } else {
        entry?.resolve()
      }
    }
  }
  child.on('message', onMessage)

  return {
    get running() {
      return tasks.running
    },
    close: () => {
      closing ??= (async () => {
        child.off('message', onMessage)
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
