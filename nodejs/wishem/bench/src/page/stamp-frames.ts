import type { FrameSource } from '@thrashplay/wishem-renderer-react'

/**
 * Wraps a frame source. `onStart` gets `source.now()` before the callback of the renderer runs.
 */
export const stampFrames = (source: FrameSource, onStart: (start: number) => void): FrameSource => ({
  now: () => source.now(),
  request: (callback) =>
    source.request((time) => {
      onStart(source.now())
      callback(time)
    }),
  cancel: (handle) => {
    source.cancel(handle)
  },
})

/**
 * The start of the frame callback that no commit has taken yet. `count` is the snapshot of a React store.
 */
export interface FrameStarts {
  subscribe: (listener: () => void) => () => void
  count: () => number
  start: (at: number) => void
  /**
   * Gives the waiting start, and clears it. Notifies no listener.
   */
  take: () => number | undefined
}

export const createFrameStarts = (): FrameStarts => {
  const listeners = new Set<() => void>()
  let started = 0
  let waiting: number | undefined
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    count: () => started,
    start: (at) => {
      waiting = at
      started += 1
      listeners.forEach((listener) => {
        listener()
      })
    },
    take: () => {
      const start = waiting
      waiting = undefined
      return start
    },
  }
}
