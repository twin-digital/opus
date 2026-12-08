import type { ClockTimer } from '@thrashplay/wishem-clock'
import type { Model } from '@thrashplay/wishem-core'
import type { ScriptsPort } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { startProductConstruct } from './product-construct.js'
import type { ProductConstruct, ProductConstructOptions } from './product-construct.js'

const LIMIT = 5000
const TEST_TIMEOUT = 20000

const MODEL: Model = { assets: [], definitions: [], entities: [] }

/**
 * Waits until `check` is true. The limit is `LIMIT`.
 */
const eventually = async (check: () => boolean, what: string) => {
  const deadline = Date.now() + LIMIT
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${what}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}

const deferred = () => {
  let resolve: () => void = () => undefined
  let reject: (error: unknown) => void = () => undefined
  const promise = new Promise<void>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

describe('startProductConstruct start and close', () => {
  const constructs: ProductConstruct[] = []

  afterEach(async () => {
    await Promise.all(constructs.splice(0).map((construct) => construct.close()))
  })

  const stopClock = vi.fn()
  const timer: ClockTimer = {
    start: () => stopClock,
  }

  /**
   * A watch whose port and `close` the test can see.
   */
  const makeWatch = () => {
    const state: { port?: ScriptsPort; portClose?: Mock<() => void>; close: Mock<() => void> } = {
      close: vi.fn<() => void>(),
    }
    const startWatch = vi.fn((port: ScriptsPort) => {
      state.port = port
      state.portClose = vi.spyOn(port, 'close')
      return Promise.resolve({ close: state.close })
    })
    return { state, startWatch }
  }

  const start = async (options: Partial<ProductConstructOptions> = {}) => {
    const construct = await startProductConstruct({
      id: 'play',
      model: MODEL,
      running: false,
      scripts: [],
      onFaultLine: () => undefined,
      timer,
      ...options,
    })
    constructs.push(construct)
    return construct
  }

  it('starts the watch one time with the port of the scripts', { timeout: TEST_TIMEOUT }, async () => {
    const { state, startWatch } = makeWatch()
    await start({ startWatch })
    expect(startWatch).toHaveBeenCalledTimes(1)
    expect(state.port).toBeDefined()
  })

  it('closes the watch, the port of the scripts, and the clock on close()', { timeout: TEST_TIMEOUT }, async () => {
    stopClock.mockClear()
    const { state, startWatch } = makeWatch()
    const construct = await start({ startWatch })
    expect(state.close).not.toHaveBeenCalled()
    await construct.close()
    expect(state.close).toHaveBeenCalledTimes(1)
    expect(state.portClose).toHaveBeenCalledTimes(1)
    expect(stopClock).toHaveBeenCalledTimes(1)
  })

  it('waits for a held start of the scripts before it closes the watch', { timeout: TEST_TIMEOUT }, async () => {
    const { state, startWatch } = makeWatch()
    const hold = deferred()
    const construct = await start({ startWatch, holdScriptsStart: hold.promise })
    expect(startWatch).not.toHaveBeenCalled()
    let closed = false
    const closing = construct.close().then(() => {
      closed = true
    })
    await Promise.resolve()
    expect(closed).toBe(false)
    hold.resolve()
    await closing
    expect(startWatch).toHaveBeenCalledTimes(1)
    expect(state.close).toHaveBeenCalledTimes(1)
    expect(state.portClose).toHaveBeenCalledTimes(1)
  })

  it('gives the error of a failed start of the watch to onError', { timeout: TEST_TIMEOUT }, async () => {
    const error = new Error('watch failed')
    const onError = vi.fn()
    const construct = await start({ startWatch: () => Promise.reject(error), onError })
    await eventually(() => onError.mock.calls.length > 0, 'onError')
    expect(onError).toHaveBeenCalledWith(error)
    await expect(construct.close()).resolves.toBeUndefined()
  })

  it('gives the error of a failed hold of the start to onError', { timeout: TEST_TIMEOUT }, async () => {
    const error = new Error('hold failed')
    const onError = vi.fn()
    const hold = deferred()
    const construct = await start({ holdScriptsStart: hold.promise, onError })
    hold.reject(error)
    await eventually(() => onError.mock.calls.length > 0, 'onError')
    expect(onError).toHaveBeenCalledWith(error)
    await expect(construct.close()).resolves.toBeUndefined()
  })

  it(
    'closes the watch and the port of the scripts, and rejects, when the clock cannot start',
    { timeout: TEST_TIMEOUT },
    async () => {
      const { state, startWatch } = makeWatch()
      const failing: ClockTimer = {
        start: () => {
          throw new Error('clock failed')
        },
      }
      await expect(start({ startWatch, timer: failing })).rejects.toThrow('clock failed')
      expect(state.close).toHaveBeenCalledTimes(1)
      expect(state.portClose).toHaveBeenCalledTimes(1)
    },
  )
})
