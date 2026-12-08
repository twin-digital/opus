// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { within, withCleanup, type Defer } from './limits.ts'

const never = () => new Promise<never>(() => undefined)

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('a wait with a limit', () => {
  it('gives the value of work that ends in time, and leaves no timer', async () => {
    await expect(within('the start', 1000, Promise.resolve(7))).resolves.toBe(7)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gives the error of work that fails in time', async () => {
    await expect(within('the start', 1000, Promise.reject(new Error('no port')))).rejects.toThrow('no port')
  })

  it('rejects with the name of the work after the limit', async () => {
    const result = expect(within('the start', 1000, never())).rejects.toThrow('the start did not end in 1000 ms.')

    await vi.advanceTimersByTimeAsync(1000)

    await result
  })
})

describe('the cleanup of a case', () => {
  it('runs each step after the work, the last step first', async () => {
    const calls: string[] = []

    const value = await withCleanup(1000, (defer) => {
      defer('the folder', () => calls.push('folder'))
      defer('the server', () => Promise.resolve(calls.push('server')))
      calls.push('work')
      return Promise.resolve(7)
    })

    expect(value).toBe(7)
    expect(calls).toEqual(['work', 'server', 'folder'])
  })

  it('runs each step when other steps throw, reject, or hang, and throws the error of the work', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const calls: string[] = []
    const result = expect(
      withCleanup(1000, (defer) => {
        defer('the folder', () => calls.push('folder'))
        defer('the construct', never)
        defer('the server', () => Promise.reject(new Error('server')))
        defer('the browser', () => {
          throw new Error('browser')
        })
        return Promise.reject(new Error('the first error'))
      }),
    ).rejects.toThrow('the first error')

    await vi.advanceTimersByTimeAsync(1000)

    await result
    expect(calls).toEqual(['folder'])
    expect(log).toHaveBeenCalledTimes(3)
  })

  it('throws the error of the first step that fails when the work does not fail', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = expect(
      withCleanup(1000, (defer) => {
        defer('the construct', () => Promise.reject(new Error('later')))
        defer('the server', never)
        return Promise.resolve(7)
      }),
    ).rejects.toThrow('the server did not end in 1000 ms.')

    await vi.advanceTimersByTimeAsync(1000)

    await result
  })

  it('runs at once a step that comes after the cleanup', async () => {
    const close = vi.fn()
    let late: Defer | undefined

    await withCleanup(1000, (defer) => {
      late = defer
      return Promise.resolve()
    })
    late?.('the server', close)
    await vi.advanceTimersByTimeAsync(0)

    expect(close).toHaveBeenCalledOnce()
  })
})
