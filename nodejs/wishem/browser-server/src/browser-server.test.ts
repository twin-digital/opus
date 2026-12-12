import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execFileSync: vi.fn<(command: string, args: string[]) => string>(),
  spawn: vi.fn(),
  endMarkedProcesses: vi.fn<(entry: string) => Promise<number>>(),
}))

vi.mock('node:child_process', () => ({ execFileSync: mocks.execFileSync, spawn: mocks.spawn }))
vi.mock('node:module', () => ({ createRequire: () => ({ resolve: () => '/fake/package.json' }) }))
vi.mock('node:fs', () => ({ readFileSync: () => '{"version":"1.2.3"}' }))
vi.mock('./marked-processes.js', () => ({ endMarkedProcesses: mocks.endMarkedProcesses }))

import { runBrowserServer } from './browser-server.js'

/**
 * A command process that records the signals that it gets.
 */
class FakeChild extends EventEmitter {
  kill = vi.fn()
}

const dockerOutput = (args: string[]): string => {
  const [verb] = args
  if (verb === 'logs') {
    return 'Listening on ws://0.0.0.0:3300'
  }
  if (verb === 'port') {
    return '127.0.0.1:49153'
  }
  if (verb === 'context') {
    return 'unix:///var/run/docker.sock'
  }
  return 'ok'
}

describe('runBrowserServer', () => {
  let child: FakeChild
  let handlers: Partial<Record<string, () => void>>
  let exit: ReturnType<typeof vi.fn>
  const dockerCalls: string[][] = []

  const start = async () => {
    await runBrowserServer({ packageDir: '/fake' })
    return mocks.spawn.mock.calls[0] as [string, string[], { env: Record<string, string> }]
  }

  const mark = (env: Record<string, string>) => {
    const entries = Object.entries(env).filter(([name]) => name === 'WISHEM_BROWSER_SERVER_RUN')
    return entries.map(([name, value]) => `${name}=${value}`)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubEnv('WISHEM_BROWSER_HOST', '127.0.0.1')
    dockerCalls.length = 0
    child = new FakeChild()
    handlers = {}
    exit = vi.fn()
    mocks.spawn.mockReset().mockReturnValue(child)
    mocks.endMarkedProcesses.mockReset().mockResolvedValue(0)
    mocks.execFileSync.mockReset().mockImplementation((_command, args) => {
      dockerCalls.push(args)
      return dockerOutput(args)
    })
    vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'browser-server.ts', 'run-tests', '--flag'])
    vi.spyOn(process, 'exit').mockImplementation(exit as unknown as typeof process.exit)
    vi.spyOn(process, 'on').mockImplementation(((name: string, handler: () => void) => {
      handlers[name] = handler
      return process
    }) as unknown as typeof process.on)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('runs the command with a mark in its environment and the browser endpoint', async () => {
    const [command, args, options] = await start()
    expect(command).toBe('run-tests')
    expect(args).toEqual(['--flag'])
    expect(options.env.WISHEM_BROWSER_SERVER_RUN).toMatch(/^[0-9a-f]{16}$/)
    expect(options.env.WISHEM_BROWSER_WS_ENDPOINT).toMatch(/^ws:\/\/127\.0\.0\.1:49153\/[0-9a-f]{32}$/)
  })

  it('ends the processes with the mark of the command, then exits with its exit code', async () => {
    const [, , options] = await start()
    child.emit('exit', 5)
    await vi.advanceTimersByTimeAsync(0)
    expect(mocks.endMarkedProcesses).toHaveBeenCalledExactlyOnceWith(mark(options.env)[0])
    expect(exit).toHaveBeenCalledExactlyOnceWith(5)
  })

  it('exits with code 1 when the command has no exit code', async () => {
    await start()
    child.emit('exit', null)
    await vi.advanceTimersByTimeAsync(0)
    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('forwards a signal to the command, and sends SIGKILL 15 seconds later', async () => {
    await start()
    handlers.SIGTERM?.()
    expect(child.kill).toHaveBeenCalledExactlyOnceWith('SIGTERM')
    await vi.advanceTimersByTimeAsync(14_999)
    expect(child.kill).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(child.kill).toHaveBeenLastCalledWith('SIGKILL')
  })

  it('sends no SIGKILL when the command ends in the grace window', async () => {
    await start()
    handlers.SIGINT?.()
    child.emit('exit', 0)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(child.kill).toHaveBeenCalledExactlyOnceWith('SIGINT')
  })

  it('names the container with the option container, for the run, the removal, and the hook', async () => {
    let hookContainer = ''
    await runBrowserServer({
      packageDir: '/fake',
      container: 'wishem-playwright-driver-abc',
      afterStart: ({ container }) => {
        hookContainer = container
        return Promise.resolve()
      },
    })
    const run = dockerCalls.find(([verb]) => verb === 'run') ?? []
    expect(run[run.indexOf('--name') + 1]).toBe('wishem-playwright-driver-abc')
    expect(dockerCalls).toContainEqual(['rm', '-f', 'wishem-playwright-driver-abc'])
    expect(hookContainer).toBe('wishem-playwright-driver-abc')
    handlers.exit?.()
    expect(dockerCalls.at(-1)).toEqual(['rm', '-f', 'wishem-playwright-driver-abc'])
  })

  it('removes the browser container when the process exits', async () => {
    await start()
    handlers.exit?.()
    expect(dockerCalls.at(-1)).toEqual(['rm', '-f', expect.stringMatching(/^wishem-playwright-/)])
  })

  it('adds --rm, the idle watcher, and the labels with an idle limit', async () => {
    await runBrowserServer({ packageDir: '/fake', idleLimitSeconds: 600, labels: { 'wishem.owner': 'h:1' } })
    const run = dockerCalls.find(([verb]) => verb === 'run') ?? []
    expect(run).toContain('--rm')
    expect(run[run.indexOf('--label') + 1]).toBe('wishem.owner=h:1')
    expect(run.at(-1)).toContain('-ge 600')
  })

  it('adds no --rm and no watcher without an idle limit', async () => {
    await runBrowserServer({ packageDir: '/fake' })
    const run = dockerCalls.find(([verb]) => verb === 'run') ?? []
    expect(run).not.toContain('--rm')
    expect(run.at(-1)).not.toContain('idle')
  })
})
