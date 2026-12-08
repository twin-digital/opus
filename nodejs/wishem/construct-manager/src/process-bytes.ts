import type { TaskExecutor, TaskOutcome } from '@thrashplay/wishem-update'

export interface BytesRequestsOptions {
  /**
   * Sends a message to the parent. Rejects when the send fails.
   */
  send: (message: object) => Promise<void>
  /**
   * The limit of the wait for an answer, in milliseconds.
   */
  answerMs: number
}

export interface BytesRequests {
  /**
   * Asks the parent for the bytes of a hash. Resolves `undefined` for no bytes. Rejects for an error, for no answer in `answerMs`, and for a failed send.
   */
  read(hash: string): Promise<Uint8Array | undefined>
  /**
   * Gives a message of the parent. A message that is not an answer to an open request does nothing.
   */
  answer(message: unknown): void
}

interface Pending {
  resolve: (bytes: Uint8Array | undefined) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

/**
 * The open requests for bytes of a product construct process.
 */
export const createBytesRequests = ({ send, answerMs }: BytesRequestsOptions): BytesRequests => {
  const pending = new Map<number, Pending>()
  let next = 0

  const take = (request: number): Pending | undefined => {
    const entry = pending.get(request)
    if (entry !== undefined) {
      pending.delete(request)
      clearTimeout(entry.timer)
    }
    return entry
  }

  return {
    read: (hash) =>
      new Promise<Uint8Array | undefined>((resolve, reject) => {
        next += 1
        const request = next
        const timer = setTimeout(() => {
          take(request)?.reject(new Error(`The parent did not answer in ${answerMs} ms.`))
        }, answerMs)
        pending.set(request, { resolve, reject, timer })
        send({ t: 'bytes', request, hash }).catch((error: unknown) => {
          take(request)?.reject(error instanceof Error ? error : new Error(String(error)))
        })
      }),
    answer: (message) => {
      const item = (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>
      if (item.t !== 'bytes-answer' || typeof item.request !== 'number') {
        return
      }
      const entry = take(item.request)
      if (entry === undefined) {
        return
      }
      if (item.error === true) {
        entry.reject(new Error('The bytes cannot be read now.'))
      } else if (typeof item.base64 === 'string') {
        entry.resolve(new Uint8Array(Buffer.from(item.base64, 'base64')))
      } else {
        entry.resolve(undefined)
      }
    },
  }
}

export interface TaskCallsOptions {
  /**
   * Sends a message to the parent. Rejects when the send fails.
   */
  send: (message: object) => Promise<void>
}

export interface TaskCalls {
  /**
   * The executor of the task runner. It sends `task-run` and `task-stop` to the parent, and never rejects.
   */
  execute: TaskExecutor
  /**
   * Gives a message of the parent. Only `task-progress` and `task-done` of an open task do something.
   */
  message(message: unknown): void
}

interface OpenCall {
  resolve: (outcome: TaskOutcome) => void
  progress: (message: string) => void
}

/**
 * The open task calls of a product construct process. The parent runs each task in its task process.
 */
export const createTaskCalls = ({ send }: TaskCallsOptions): TaskCalls => {
  const open = new Map<number, OpenCall>()
  let next = 0

  return {
    execute: (request, signal, progress) =>
      new Promise<TaskOutcome>((resolve) => {
        next += 1
        const task = next
        open.set(task, { resolve, progress })
        const stop = () => {
          if (open.has(task)) {
            send({ t: 'task-stop', task }).catch(() => undefined)
          }
        }
        send({ t: 'task-run', task, request }).catch((error: unknown) => {
          open.delete(task)
          resolve({ error: error instanceof Error ? error.message : String(error) })
        })
        if (signal.aborted) {
          stop()
        } else {
          signal.addEventListener('abort', stop, { once: true })
        }
      }),
    message: (message) => {
      const item = (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>
      const call = typeof item.task === 'number' ? open.get(item.task) : undefined
      if (call === undefined) {
        return
      }
      if (item.t === 'task-progress' && typeof item.message === 'string') {
        call.progress(item.message)
      } else if (item.t === 'task-done' && typeof item.task === 'number') {
        open.delete(item.task)
        call.resolve(item.outcome as TaskOutcome)
      }
    },
  }
}
