import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostReply, HostRequest } from './protocol.js'

const hoisted = vi.hoisted(() => ({
  loadScriptSet: vi.fn(),
  watchProductScripts: vi.fn(),
  createUpdateSubsystem: vi.fn(),
  watchClose: vi.fn(),
  apply: vi.fn(),
}))

vi.mock('@thrashplay/wishem-scripts/node', () => ({ loadScriptSet: hoisted.loadScriptSet }))
vi.mock('@thrashplay/wishem-scripts/script-errors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@thrashplay/wishem-scripts/script-errors')>()),
  handleScriptErrors: vi.fn(),
}))
vi.mock('@thrashplay/wishem-update', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@thrashplay/wishem-update')>()),
  createUpdateSubsystem: hoisted.createUpdateSubsystem,
}))
vi.mock('../watch-product-scripts.js', () => ({ watchProductScripts: hoisted.watchProductScripts }))

const CONSOLE_NAMES = ['log', 'info', 'warn', 'error', 'debug'] as const
const SET = { scripts: [], digests: {}, digest: 'v1' }
const MODEL = { assets: [], definitions: [], entities: [] }

const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve)
  })

describe('the script process entry', () => {
  const handlers = new Map<string, (...args: never[]) => void>()
  const originalConsole = Object.fromEntries(CONSOLE_NAMES.map((name) => [name, console[name]]))
  const realProcess = process
  let sent: HostReply[] = []

  beforeEach(() => {
    sent = []
    handlers.clear()
    hoisted.loadScriptSet.mockReset().mockResolvedValue(SET)
    hoisted.watchClose.mockReset()
    hoisted.watchProductScripts.mockReset().mockResolvedValue({ close: hoisted.watchClose })
    hoisted.apply.mockReset()
    hoisted.createUpdateSubsystem
      .mockReset()
      .mockReturnValue({ initial: { n: 0 }, inputs: ['x/y'], apply: hoisted.apply })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    for (const name of CONSOLE_NAMES) {
      console[name] = originalConsole[name] as never
    }
    vi.unstubAllGlobals()
  })

  /**
   * Loads the entry with a stand-in for the global `process`. The real `process` stays as it is.
   */
  const load = async (options: { send?: boolean; connected?: boolean } = {}) => {
    const exit = vi.fn()
    const overrides: Record<string, unknown> = {
      send:
        options.send === false ?
          undefined
        : (message: HostReply) => {
            sent.push(message)
            return true
          },
      connected: options.connected ?? true,
      exit,
      on: (event: string, listener: (...args: any[]) => void) => {
        if (event === 'message' || event === 'disconnect') {
          handlers.set(event, listener)
        } else {
          realProcess.on(event, listener)
        }
      },
    }
    vi.stubGlobal(
      'process',
      new Proxy(realProcess, {
        get: (target, key) => {
          if (Object.hasOwn(overrides, key)) {
            return overrides[key as string]
          }
          const value: unknown = Reflect.get(target, key, target)
          return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value
        },
      }),
    )
    vi.resetModules()
    await import('./process.js')
    const receive = (message: HostRequest): void => {
      ;(handlers.get('message') as (message: HostRequest) => void)(message)
    }
    return { exit, receive }
  }

  const start = async (extra: Partial<Extract<HostRequest, { type: 'start' }>> = {}) => {
    const loaded = await load()
    loaded.receive({ type: 'start', folder: '/scripts', targets: [], ...extra })
    await flush()
    return loaded
  }

  describe('the console', () => {
    it('sends a line message for each method of the console', async () => {
      await load()
      for (const name of CONSOLE_NAMES) {
        console[name]('text', name, 7)
      }
      expect(sent).toEqual(CONSOLE_NAMES.map((name) => ({ type: 'line', text: `text ${name} 7` })))
    })

    it('sends no message when the channel is not connected', async () => {
      await load({ connected: false })
      console.log('text')
      expect(sent).toEqual([])
    })
  })

  it('ends with exit code 1 and a text on the standard error when the process has no IPC channel', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const { exit } = await load({ send: false })
    expect(exit).toHaveBeenCalledWith(1)
    expect(write).toHaveBeenCalledWith('This file runs as a child process with an IPC channel.\n')
  })

  describe('start', () => {
    it('sends ready with the initial part, the inputs, and the PID', async () => {
      await start()
      expect(sent).toEqual([
        {
          type: 'ready',
          initial: { n: 0 },
          inputs: ['x/y'],
          pid: process.pid,
          version: 1,
          digest: 'v1',
          digests: {},
          changed: [],
        },
      ])
    })

    it('gives quietMs and warnEvery to the watch when the message has them', async () => {
      await start({ quietMs: 7, warnEvery: 9 })
      expect(hoisted.watchProductScripts.mock.calls[0]?.[3]).toMatchObject({ quietMs: 7, warnEvery: 9 })
    })

    it('gives neither quietMs nor warnEvery to the watch when the message has none', async () => {
      await start()
      const options = hoisted.watchProductScripts.mock.calls[0]?.[3] as object
      expect(Object.keys(options)).toEqual(['onLine', 'reportUnchanged'])
      expect(options).toMatchObject({ reportUnchanged: true })
    })

    it('sends start-failed and ends with exit code 1 after 50 ms when the load fails', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      hoisted.loadScriptSet.mockRejectedValue(new Error('The folder is not there.'))
      const { exit, receive } = await load()
      receive({ type: 'start', folder: '/scripts', targets: [] })
      await vi.advanceTimersByTimeAsync(49)
      expect(sent).toEqual([{ type: 'start-failed', message: 'The folder is not there.' }])
      expect(exit).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(exit).toHaveBeenCalledTimes(1)
      expect(exit).toHaveBeenCalledWith(1)
    })
  })

  describe('scans of the watch', () => {
    const portOf = (): { reloadFailed: (message: string) => Promise<unknown> } =>
      hoisted.watchProductScripts.mock.calls[0]?.[1] as never

    it('numbers the scans from 1 and sends the message of a failed load', async () => {
      const { receive } = await start()
      sent.length = 0
      const first = portOf().reloadFailed('The load failed.')
      const second = portOf().reloadFailed('Again.')
      expect(sent).toEqual([
        { type: 'scan', scan: 1, changed: [], error: 'The load failed.' },
        { type: 'scan', scan: 2, changed: [], error: 'Again.' },
      ])
      receive({ type: 'scanned', scan: 2, result: { ok: true, seq: 9 } })
      receive({ type: 'scanned', scan: 1, result: { ok: true, seq: 8 } })
      expect(await first).toEqual({ ok: true, seq: 8 })
      expect(await second).toEqual({ ok: true, seq: 9 })
    })
  })

  describe('apply', () => {
    const part = { id: 'part' }
    const request = (state: object, id = 4) =>
      ({
        type: 'apply',
        id,
        part,
        input: { seq: 1, source: 's', type: 'x/y', payload: null },
        state,
      }) as unknown as HostRequest

    const joinedOf = (): Record<string, unknown> => {
      const context = hoisted.apply.mock.calls[0]?.[2] as { read: () => Record<string, unknown> }
      return context.read()
    }

    it('gives the store, and the time only when the request has it', async () => {
      const { receive } = await start()
      sent.length = 0
      hoisted.apply.mockReturnValue(part)
      receive(request({ store: MODEL }))
      expect(Object.keys(joinedOf())).toEqual(['store'])
      hoisted.apply.mockClear()
      receive(request({ store: MODEL, time: { running: true } }))
      expect(joinedOf()).toEqual({ store: MODEL, time: { running: true } })
    })

    it('gives the byte index part and the parts of a target only when the request has them', async () => {
      const { receive } = await start({ byteIndex: 'bytes', targets: ['product'] })
      sent.length = 0
      hoisted.apply.mockReturnValue(part)
      receive(request({ store: MODEL, bytes: { n: 1 } as never, product: MODEL }))
      expect(joinedOf()).toEqual({ store: MODEL, bytes: { n: 1 }, product: MODEL })
      expect(Object.keys(joinedOf())).not.toContain('product-bytes')
      hoisted.apply.mockClear()
      receive(request({ store: MODEL, product: MODEL, 'product-bytes': { n: 2 } as never }))
      expect(joinedOf()).toEqual({ store: MODEL, product: MODEL, 'product-bytes': { n: 2 } })
    })

    it('answers same for an unchanged part, and part for a new part', async () => {
      const { receive } = await start()
      sent.length = 0
      hoisted.apply.mockReturnValueOnce(part)
      receive(request({ store: MODEL }, 5))
      hoisted.apply.mockReturnValueOnce({ id: 'next' })
      receive(request({ store: MODEL }, 6))
      expect(sent).toEqual([
        { id: 5, type: 'same' },
        { id: 6, type: 'part', part: { id: 'next' } },
      ])
    })
  })

  describe('the gate of a gated start', () => {
    const optionsOfSubsystem = () =>
      hoisted.createUpdateSubsystem.mock.calls[0]?.[0] as { isPerson?: (source: string) => boolean }

    it('gives the update subsystem the person of the current request', async () => {
      const { receive } = await start({ gated: true })
      const answers: (boolean | undefined)[] = []
      hoisted.apply.mockImplementation((part) => {
        answers.push(optionsOfSubsystem().isPerson?.('any'))
        return part as unknown
      })
      for (const person of [true, false]) {
        receive({
          type: 'apply',
          id: 4,
          part: {},
          input: { seq: 1, source: 's', type: 'x/y', payload: null },
          state: { store: MODEL },
          person,
        } as unknown as HostRequest)
      }
      expect(answers).toEqual([true, false])
    })

    it('gives the update subsystem no isPerson with no gated start', async () => {
      await start()
      expect(Object.keys(optionsOfSubsystem())).not.toContain('isPerson')
    })
  })

  describe('the end', () => {
    it('closes the watch and ends with exit code 0 at the close message', async () => {
      const { exit, receive } = await start()
      receive({ type: 'close' })
      expect(hoisted.watchClose).toHaveBeenCalledTimes(1)
      expect(exit).toHaveBeenCalledTimes(1)
      expect(exit).toHaveBeenCalledWith(0)
    })

    it('closes the watch and ends with exit code 0 when the channel disconnects', async () => {
      const { exit } = await start()
      ;(handlers.get('disconnect') as () => void)()
      expect(hoisted.watchClose).toHaveBeenCalledTimes(1)
      expect(exit).toHaveBeenCalledWith(0)
    })
  })
})
