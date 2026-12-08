export type QueueReason = 'busy' | 'unwanted' | 'closed'

/**
 * The reason that the queue does not run a task.
 */
export class QueueError extends Error {
  readonly reason: QueueReason

  constructor(reason: QueueReason) {
    super(`The task does not run: ${reason}.`)
    this.name = 'QueueError'
    this.reason = reason
  }
}

export interface CheckQueue {
  /**
   * Runs `task` when its turn comes. Rejects with a `QueueError`: `busy` when the queue holds the running task and
   * `maxWaiting` waiting tasks, `unwanted` when `isWanted` gives `false` at the turn, `closed` after `close`.
   */
  enqueue<T>(task: () => Promise<T>, isWanted?: () => boolean): Promise<T>
  /**
   * Rejects each waiting task with `closed`. The running task continues. Later tasks reject with `closed`.
   */
  close(): void
}

interface Entry {
  readonly start: () => void
  readonly refuse: (reason: QueueReason) => void
  readonly isWanted: () => boolean
}

/**
 * One task runs at a time, in the order of `enqueue`. At most `maxWaiting` tasks wait.
 */
export const createQueue = (maxWaiting = 4): CheckQueue => {
  const waiting: Entry[] = []
  let isRunning = false
  let isClosed = false

  const next = (): void => {
    isRunning = false
    for (let entry = waiting.shift(); entry !== undefined; entry = waiting.shift()) {
      if (entry.isWanted()) {
        isRunning = true
        entry.start()
        return
      }
      entry.refuse('unwanted')
    }
  }

  return {
    enqueue: <T>(task: () => Promise<T>, isWanted: () => boolean = () => true): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        if (isClosed) {
          reject(new QueueError('closed'))
          return
        }
        if (isRunning && waiting.length >= maxWaiting) {
          reject(new QueueError('busy'))
          return
        }
        const entry: Entry = {
          start: () => {
            let running: Promise<T>
            try {
              running = task()
            } catch (error) {
              running = Promise.reject(error instanceof Error ? error : new Error(String(error)))
            }
            running.then(resolve, reject).finally(next)
          },
          refuse: (reason) => {
            reject(new QueueError(reason))
          },
          isWanted,
        }
        if (isRunning) {
          waiting.push(entry)
        } else if (isWanted()) {
          isRunning = true
          entry.start()
        } else {
          entry.refuse('unwanted')
        }
      }),
    close: () => {
      isClosed = true
      for (const entry of waiting.splice(0)) {
        entry.refuse('closed')
      }
    },
  }
}
