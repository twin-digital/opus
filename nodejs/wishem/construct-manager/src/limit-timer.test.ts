import { describe, expect, it } from 'vitest'
import { recordingLimitTimer } from './limit-timer-support.js'

const WAIT_MS = 10_000

/**
 * Resolves when the real timer of `ms` ends. The test sets it after the timer that it checks.
 */
const after = (timer: ReturnType<typeof recordingLimitTimer>, ms: number): Promise<void> =>
  new Promise<void>((resolve) => timer.set(resolve, ms))

describe('recordingLimitTimer', () => {
  it('records the milliseconds in order', () => {
    const timer = recordingLimitTimer()
    const cancels = [timer.set(() => undefined, 30_000), timer.set(() => undefined, 10_000)]
    expect(timer.calls).toEqual([30_000, 10_000])
    cancels.forEach((cancel) => {
      cancel()
    })
  })

  it('fires each pending callback with these milliseconds at once', () => {
    const timer = recordingLimitTimer()
    const fired: string[] = []
    timer.set(() => fired.push('a'), 20_000)
    timer.set(() => fired.push('b'), 20_000)
    timer.set(() => fired.push('c'), 40_000)
    timer.fire(20_000)
    expect(fired).toEqual(['a', 'b'])
    timer.fire(20_000)
    expect(fired).toEqual(['a', 'b'])
    timer.fire(40_000)
    expect(fired).toEqual(['a', 'b', 'c'])
  })

  it('does not fire a cancelled timer', async () => {
    const timer = recordingLimitTimer()
    let fired = false
    const cancel = timer.set(() => {
      fired = true
    }, 50)
    cancel()
    timer.fire(50)
    await after(timer, 100)
    expect(fired).toBe(false)
  })

  it('fires an unfired timer in real time', async () => {
    const timer = recordingLimitTimer()
    const fired = new Promise<void>((resolve) => timer.set(resolve, 50))
    await expect(
      Promise.race([fired, new Promise((_r, reject) => setTimeout(reject, WAIT_MS))]),
    ).resolves.toBeUndefined()
  })

  it('does not fire a timer twice after fire and the real time', async () => {
    const timer = recordingLimitTimer()
    let count = 0
    timer.set(() => count++, 100)
    timer.fire(100)
    await after(timer, 200)
    expect(count).toBe(1)
  })

  it('resolves pending(ms) when a timer with these milliseconds is set', async () => {
    const timer = recordingLimitTimer()
    let resolved = false
    const waiting = timer.pending(5000).then(() => {
      resolved = true
    })
    timer.set(() => undefined, 10_000)
    await Promise.resolve()
    expect(resolved).toBe(false)
    const cancel = timer.set(() => undefined, 5000)
    await waiting
    expect(resolved).toBe(true)
    cancel()
  })

  it('resolves pending(ms) at once when a timer is pending, and not for a cancelled or fired one', async () => {
    const timer = recordingLimitTimer()
    const cancel = timer.set(() => undefined, 5000)
    await timer.pending(5000)
    cancel()
    let resolved = false
    const waiting = timer.pending(5000).then(() => {
      resolved = true
    })
    await Promise.resolve()
    expect(resolved).toBe(false)
    timer.set(() => undefined, 6000)
    timer.fire(6000)
    const next = timer.set(() => undefined, 5000)
    await waiting
    next()
  })
})
