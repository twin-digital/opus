/**
 * Starts the timers of the time limits. For tests.
 */
export interface LimitTimer {
  /**
   * Calls `callback` after `ms` milliseconds. Returns a function that cancels the call.
   */
  set(callback: () => void, ms: number): () => void
}

/**
 * The timer of the time limits that the code uses with no option: `setTimeout` and `clearTimeout`.
 */
export const realLimitTimer: LimitTimer = {
  set: (callback, ms) => {
    const timer = setTimeout(callback, ms)
    return () => {
      clearTimeout(timer)
    }
  },
}
