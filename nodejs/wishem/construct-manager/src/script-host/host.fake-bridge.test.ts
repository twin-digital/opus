import { ScriptError } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostReply } from './protocol.js'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'

interface FakeBridge {
  posts: unknown[]
  callSync: ReturnType<typeof vi.fn>
  close: ReturnType<typeof vi.fn>
  post: ReturnType<typeof vi.fn>
  onMessage: (listener: (message: HostReply) => void) => () => void
  onEnded: (listener: (ended: { code: number | null; signal: string | null }) => void) => () => void
  deliver: (message: HostReply) => void
  end: (code: number | null, signal: string | null) => void
}

const hoisted = vi.hoisted(() => ({
  bridges: [] as unknown[],
  proxies: [] as { options: Record<string, unknown>; ended: ReturnType<typeof vi.fn> }[],
  startBridge: vi.fn(),
  scriptProcessOptions: vi.fn(),
  reply: { current: 'ready' },
}))

vi.mock('./call-sync.js', () => ({ startBridge: hoisted.startBridge }))
vi.mock('../script-process.js', () => ({ scriptProcessOptions: hoisted.scriptProcessOptions }))
vi.mock('./proxy.js', () => ({
  createUpdateProxy: (options: Record<string, unknown>) => {
    const ended = vi.fn()
    hoisted.proxies.push({ options, ended })
    return { update: { id: 'update' }, state: 'running', failure: undefined, ended }
  },
}))

const READY: HostReply = {
  type: 'ready',
  pid: 4242,
  initial: {} as never,
  inputs: [],
  version: 1,
  digest: 'v1',
  digests: {},
  changed: [],
}

describe('startScriptHost with a fake bridge', () => {
  const hosts: ScriptHost[] = []

  beforeEach(() => {
    hoisted.bridges.splice(0)
    hoisted.proxies.splice(0)
    hoisted.reply.current = 'ready'
    hoisted.scriptProcessOptions.mockReset()
    hoisted.scriptProcessOptions.mockReturnValue({ execArgv: ['--x'], env: { E: '1' } })
    hoisted.startBridge.mockReset()
    hoisted.startBridge.mockImplementation(() => {
      const messageListeners = new Set<(message: HostReply) => void>()
      const endListeners = new Set<(ended: { code: number | null; signal: string | null }) => void>()
      const bridge: FakeBridge = {
        posts: [],
        callSync: vi.fn(),
        close: vi.fn(() => Promise.resolve()),
        post: vi.fn((message: { type: string }) => {
          bridge.posts.push(message)
          if (message.type === 'start' && hoisted.reply.current === 'ready') {
            bridge.deliver(READY)
          }
          if (message.type === 'start' && hoisted.reply.current === 'start-failed') {
            bridge.deliver({ type: 'start-failed', message: 'no prop map' })
          }
        }),
        onMessage: (listener) => {
          messageListeners.add(listener)
          return () => messageListeners.delete(listener)
        },
        onEnded: (listener) => {
          endListeners.add(listener)
          return () => endListeners.delete(listener)
        },
        deliver: (message) => {
          for (const listener of messageListeners) {
            listener(message)
          }
        },
        end: (code, signal) => {
          for (const listener of endListeners) {
            listener({ code, signal })
          }
        },
      }
      hoisted.bridges.push(bridge)
      return bridge
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    hosts.splice(0)
  })

  const bridge = (): FakeBridge => hoisted.bridges.at(-1) as FakeBridge

  const open = async (options: Partial<Parameters<typeof startScriptHost>[0]> = {}) => {
    const lines: string[] = []
    const host = await startScriptHost({ folder: '/scripts', onLine: (line) => lines.push(line), ...options })
    hosts.push(host)
    return { host, lines }
  }

  const watchLine = (text: string): void => {
    bridge().deliver({ type: 'watch-line', text })
  }

  const scan = (n: number): void => {
    bridge().deliver({ type: 'scan', scan: n, changed: ['A'] })
  }

  it('gives the folder and no link to the options of the script process, and starts the bridge with them', async () => {
    await open()
    expect(hoisted.scriptProcessOptions.mock.calls[0]).toStrictEqual(['/scripts', { link: false, slots: true }])
    expect(hoisted.startBridge).toHaveBeenCalledWith(expect.objectContaining({ execArgv: ['--x'], env: { E: '1' } }))
  })

  it('gives the Node.js version and the platform to the options of the script process', async () => {
    await open({ nodeVersion: 'v22.1.0', platform: 'win32' })
    expect(hoisted.scriptProcessOptions.mock.calls[0]).toStrictEqual([
      '/scripts',
      { link: false, slots: true, nodeVersion: 'v22.1.0', platform: 'win32' },
    ])
  })

  it('gives the slot read paths to the options of its task process', async () => {
    const { host } = await open()
    // The throw ends the task before a process starts.
    hoisted.scriptProcessOptions.mockImplementationOnce(() => {
      throw new Error('no process in this test')
    })
    await host.tasks.execute({ mark: {} } as never, new AbortController().signal, () => undefined)
    expect(hoisted.scriptProcessOptions.mock.calls[1]).toStrictEqual([
      '/scripts',
      { link: false, net: true, slots: true },
    ])
  })

  it('gives the warning of the read paths to onWarning at the start, and not to onLine', async () => {
    hoisted.scriptProcessOptions.mockReturnValue({ execArgv: [], env: {}, readPaths: { warning: 'too many' } })
    const warnings: string[] = []
    const { lines } = await open({ onWarning: (line) => warnings.push(line) })
    expect(warnings).toEqual(['too many'])
    expect(lines).toEqual([])
  })

  it('writes the warning of the read paths with console.log when there is no onWarning', async () => {
    hoisted.scriptProcessOptions.mockReturnValue({ execArgv: [], env: {}, readPaths: { warning: 'too many' } })
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const { lines } = await open()
    expect(log.mock.calls).toEqual([['too many']])
    expect(lines).toEqual([])
  })

  it('gives the options of the watch in the start message, and no option that is not set', async () => {
    await open({ quietMs: 50, warnEvery: 3 })
    expect(bridge().posts[0]).toStrictEqual({
      type: 'start',
      folder: '/scripts',
      targets: [],
      quietMs: 50,
      warnEvery: 3,
    })
    await open()
    expect(bridge().posts[0]).toStrictEqual({ type: 'start', folder: '/scripts', targets: [] })
  })

  it('calls the script process with a limit of 5000 ms, or with the limit of the options', async () => {
    await open()
    expect(hoisted.proxies[0]?.options.callTimeoutMs).toBe(5000)
    await open({ callTimeoutMs: 1234 })
    expect(hoisted.proxies[1]?.options.callTimeoutMs).toBe(1234)
  })

  it('gives the lines of the script process to console.log when onLine is not set', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await startScriptHost({ folder: '/scripts' })
    bridge().deliver({ type: 'line', text: 'a line' })
    expect(log).toHaveBeenCalledWith('a line')
    expect(error).not.toHaveBeenCalled()
  })

  it('gives a watch line to onLine when no listener exists', async () => {
    const { lines } = await open()
    watchLine('w1')
    expect(lines).toEqual(['w1'])
  })

  it('gives a watch line to the listeners and not to onLine', async () => {
    const { host, lines } = await open()
    const got: string[] = []
    host.onWatchLine((line) => got.push(line))
    watchLine('w1')
    expect(got).toEqual(['w1'])
    expect(lines).toEqual([])
  })

  it('gives a watch line to onLine again after the last listener unsubscribed', async () => {
    const { host, lines } = await open()
    const got: string[] = []
    const off = host.onWatchLine((line) => got.push(line))
    off()
    watchLine('w1')
    expect(got).toEqual([])
    expect(lines).toEqual(['w1'])
  })

  it('gives each scan that arrives before the first listener to that listener', async () => {
    const { host } = await open()
    scan(1)
    scan(2)
    const got: number[] = []
    host.onScan((message) => got.push(message.scan))
    expect(got).toEqual([1, 2])
  })

  it('gives the backlog of the scans to one listener only', async () => {
    const { host } = await open()
    scan(1)
    host.onScan(() => undefined)
    const second: number[] = []
    host.onScan((message) => second.push(message.scan))
    expect(second).toEqual([])
  })

  it('keeps no scan in the backlog when a listener got it', async () => {
    const { host } = await open()
    host.onScan(() => undefined)
    scan(1)
    const later: number[] = []
    host.onScan((message) => later.push(message.scan))
    expect(later).toEqual([])
  })

  it('gives a scan without the message type', async () => {
    const { host } = await open()
    const got: unknown[] = []
    host.onScan((message) => got.push(message))
    scan(1)
    expect(got).toStrictEqual([{ scan: 1, changed: ['A'] }])
  })

  it('gives no scan to a listener after its unsubscribe', async () => {
    const { host } = await open()
    const got: number[] = []
    const off = host.onScan((message) => got.push(message.scan))
    off()
    scan(1)
    expect(got).toEqual([])
  })

  it('gives no down message to a listener after its unsubscribe', async () => {
    vi.spyOn(process, 'kill').mockImplementation(() => true)
    const { host } = await open()
    const got: string[] = []
    const off = host.onDown((message) => got.push(message))
    off()
    ;(hoisted.proxies[0]?.options.onDown as (message: string) => void)('down')
    expect(got).toEqual([])
  })

  it('gives no refused input to a listener after its unsubscribe', async () => {
    const { host } = await open()
    const got: unknown[] = []
    const off = host.onRefused((refused) => got.push(refused))
    off()
    ;(hoisted.proxies[0]?.options.onRefused as (input: unknown, problems: unknown[]) => void)({ seq: 1 }, [])
    expect(got).toEqual([])
  })

  it('gives the end of the script process to the proxy until close', async () => {
    const { host } = await open()
    bridge().end(3, null)
    expect(hoisted.proxies[0]?.ended).toHaveBeenCalledWith(3, null)
    await host.close()
    bridge().end(0, null)
    expect(hoisted.proxies[0]?.ended).toHaveBeenCalledTimes(1)
  })

  it('rejects with a ScriptError and closes the bridge when the script process reports a failed start', async () => {
    hoisted.reply.current = 'start-failed'
    const error = await startScriptHost({ folder: '/scripts' }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toBe('no prop map')
    expect(bridge().close).toHaveBeenCalledTimes(1)
  })

  it('names the limit of the start in seconds when the start does not end in time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    hoisted.reply.current = 'none'
    const result = startScriptHost({ folder: '/scripts', startTimeoutMs: 1500 }).catch((caught: unknown) => caught)
    await vi.advanceTimersByTimeAsync(1500)
    const error = await result
    expect((error as Error).message).toBe('the script process did not start in 1.5 seconds')
    expect(bridge().close).toHaveBeenCalledTimes(1)
  })

  it('leaves no timer after a start that ended in time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await open()
    expect(vi.getTimerCount()).toBe(0)
  })
})
