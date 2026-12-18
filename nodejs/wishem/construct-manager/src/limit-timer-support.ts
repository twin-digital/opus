import type { LimitTimer } from './limit-timer.js'

export interface RecordingLimitTimer extends LimitTimer {
  /**
   * The milliseconds of each call of `set`, in order.
   */
  readonly calls: readonly number[]
  /**
   * Calls each pending callback that has these milliseconds at once, and cancels its real timer.
   */
  fire(ms: number): void
  /**
   * Resolves when a timer with these milliseconds is set and is not cancelled or fired. Resolves at once when one is pending.
   */
  pending(ms: number): Promise<void>
}

interface Entry {
  callback: () => void
  ms: number
  cancel: () => void
}

/**
 * A limit timer for tests. It starts a real timer for each call, records the milliseconds, and fires on request.
 */
export const recordingLimitTimer = (): RecordingLimitTimer => {
  const calls: number[] = []
  const entries = new Set<Entry>()
  const waiters: { ms: number; resolve: () => void }[] = []

  const isPending = (ms: number): boolean => [...entries].some((entry) => entry.ms === ms)

  return {
    calls,
    set: (callback, ms) => {
      calls.push(ms)
      const entry: Entry = {
        ms,
        callback,
        cancel: () => {
          clearTimeout(timer)
          entries.delete(entry)
        },
      }
      const timer = setTimeout(() => {
        entries.delete(entry)
        callback()
      }, ms)
      entries.add(entry)
      for (const waiter of waiters.filter((item) => item.ms === ms)) {
        waiters.splice(waiters.indexOf(waiter), 1)
        waiter.resolve()
      }
      return entry.cancel
    },
    fire: (ms) => {
      for (const entry of [...entries].filter((item) => item.ms === ms)) {
        entry.cancel()
        entry.callback()
      }
    },
    pending: (ms) =>
      isPending(ms) ?
        Promise.resolve()
      : new Promise<void>((resolve) => {
          waiters.push({ ms, resolve })
        }),
  }
}
