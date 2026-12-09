import { REWIND_INPUT_TYPE, type Port } from '@thrashplay/wishem-hub'
import { TIME_ID, timeInputs } from './time.js'

// Timer functions and the monotonic clock that Node.js and a web browser both give, declared so that no Node.js types are needed.
declare function setInterval(callback: () => void, intervalMs: number): unknown
declare function clearInterval(handle: unknown): void
declare const performance: { now(): number }

export interface ClockTimer {
  /**
   * Calls `callback` at the interval. Returns a function that stops the calls.
   */
  start(callback: () => void, intervalMs: number): () => void
}

export interface ClockOptions {
  /**
   * The length of one tick in milliseconds. Default 50.
   */
  stepMs?: number
  /**
   * The most ticks that the clock is behind the real time. An integer. Default 5.
   */
  maxCatchUpTicks?: number
  /**
   * Default: `setInterval`.
   */
  timer?: ClockTimer
  /**
   * Real time in milliseconds. Default: `performance.now()`, a monotonic clock.
   */
  now?: () => number
}

export interface Clock {
  stop(): void
}

const defaultTimer: ClockTimer = {
  start: (callback, intervalMs) => {
    const handle = setInterval(callback, intervalMs)
    return () => {
      clearInterval(handle)
    }
  },
}

const requirePositive = (name: string, value: number): void => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`The option ${name} must be a finite number larger than 0.`)
  }
}

const isRunning = (part: unknown): boolean =>
  typeof part === 'object' && part !== null && (part as { running?: unknown }).running === true

/**
 * Starts a clock on the port of an input subsystem. While the part `time` has `running` set to `true`,
 * the clock sends one tick of `stepMs` for each `stepMs` of real time, at most one tick in each call of the timer.
 * After a late call, it asks for the next call after half a step length until it has sent each due tick.
 *
 * Throws when the port is not the port of an input subsystem, when the joined state has no part `time`,
 * or when an option is not correct.
 */
export const startClock = (port: Port, options: ClockOptions = {}): Clock => {
  const { stepMs = 50, maxCatchUpTicks = 5, timer = defaultTimer, now = () => performance.now() } = options
  requirePositive('stepMs', stepMs)
  requirePositive('maxCatchUpTicks', maxCatchUpTicks)
  if (!Number.isInteger(maxCatchUpTicks)) {
    throw new Error('The option maxCatchUpTicks must be an integer.')
  }
  if (port.subsystem.kind !== 'input') {
    throw new Error('The clock needs the port of an input subsystem.')
  }
  if (!(TIME_ID in port.read())) {
    throw new Error(`The joined state has no part "${TIME_ID}".`)
  }

  let stopped = false
  const isStopped = (): boolean => stopped
  let last = now()
  let generation = 0
  let stopTimer: () => void = () => undefined

  const restart = (delayMs: number, callback: () => void): void => {
    stopTimer()
    generation += 1
    const mine = generation
    stopTimer = timer.start(() => {
      if (mine === generation && !isStopped()) {
        callback()
      }
    }, delayMs)
  }

  const onCall = (): void => {
    if (!isRunning(port.read()[TIME_ID])) {
      last = now()
      restart(stepMs, onCall)
      return
    }
    const current = now()
    let due = Math.floor((current - last) / stepMs)
    if (due > maxCatchUpTicks) {
      last = current - maxCatchUpTicks * stepMs
      due = maxCatchUpTicks
    }
    if (due < 1) {
      restart(Math.max(1, last + stepMs - current), onCall)
      return
    }
    port.submit(timeInputs.advance(stepMs)).catch(() => undefined)
    // A stop or a pause during the submit has already set the state of the clock.
    if (isStopped() || !isRunning(port.read()[TIME_ID])) {
      return
    }
    last += stepMs
    restart(Math.max(stepMs / 2, last + stepMs - current), onCall)
  }

  const removeListener = port.subscribe((event) => {
    if (event.type === 'stopping') {
      stop()
    } else if (
      event.type === 'started' ||
      event.input.type === 'time/set-running' ||
      event.input.type === REWIND_INPUT_TYPE
    ) {
      last = now()
      if (!isStopped()) {
        restart(stepMs, onCall)
      }
    }
  })

  restart(stepMs, onCall)

  const stop = (): void => {
    if (isStopped()) {
      return
    }
    stopped = true
    stopTimer()
    removeListener()
  }

  return { stop }
}
