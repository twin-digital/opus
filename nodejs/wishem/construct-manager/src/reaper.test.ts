import { runInNewContext } from 'node:vm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startReaper } from './reaper.js'

const hoisted = vi.hoisted(() => ({
  spawn: vi.fn(),
}))

vi.mock('node:child_process', () => ({ spawn: hoisted.spawn }))

const fakeChild = () => ({ on: vi.fn(), unref: vi.fn() })

describe('startReaper', () => {
  beforeEach(() => {
    hoisted.spawn.mockReset()
    hoisted.spawn.mockReturnValue(fakeChild())
  })

  it('starts no process when the child has no pid', () => {
    startReaper(undefined)
    expect(hoisted.spawn).not.toHaveBeenCalled()
  })

  it('starts a detached process with the pid of the parent and the pid of the child', () => {
    startReaper(4321)
    expect(hoisted.spawn).toHaveBeenCalledTimes(1)
    const [command, args, options] = hoisted.spawn.mock.calls[0] as [string, string[], object]
    expect(command).toBe(process.execPath)
    expect(args.slice(0, 1)).toEqual(['-e'])
    expect(args.slice(2)).toEqual([String(process.pid), '4321'])
    expect(options).toEqual({ detached: true, stdio: 'ignore', windowsHide: true })
  })

  it('does not keep this process alive and ignores an error of the start', () => {
    const reaper = fakeChild()
    hoisted.spawn.mockReturnValue(reaper)
    startReaper(4321)
    expect(reaper.unref).toHaveBeenCalledTimes(1)
    expect(reaper.on).toHaveBeenCalledWith('error', expect.any(Function))
    const handler = reaper.on.mock.calls[0]?.[1] as () => unknown
    expect(handler()).toBeUndefined()
  })
})

describe('the code of the reaper process', () => {
  interface Signal {
    pid: number
    signal: string | number | undefined
  }

  /** Runs the code with a fake process and gives one tick of its interval. */
  const tick = (gone: readonly number[], denied: readonly number[] = []) => {
    hoisted.spawn.mockReset()
    hoisted.spawn.mockReturnValue(fakeChild())
    startReaper(200)
    const code = (hoisted.spawn.mock.calls[0] as [string, string[]])[1][1] as string
    const signals: Signal[] = []
    let exits = 0
    let callback: () => void = () => undefined
    const fake = {
      argv: ['node', '100', '200'],
      kill: (pid: number, signal?: string | number) => {
        signals.push({ pid, signal })
        if (gone.includes(pid)) {
          throw Object.assign(new Error('gone'), { code: 'ESRCH' })
        }
        if (denied.includes(pid)) {
          throw Object.assign(new Error('denied'), { code: 'EPERM' })
        }
        return true
      },
      exit: () => {
        exits += 1
      },
    }
    runInNewContext(code, {
      process: fake,
      Number,
      setInterval: (next: () => void) => {
        callback = next
        return 0
      },
    })
    callback()
    return { signals, exits }
  }

  it('does nothing while the parent and the child run, and only probes with signal 0', () => {
    const { signals, exits } = tick([])
    expect(exits).toBe(0)
    expect(signals.length).toBeGreaterThan(0)
    expect(signals.every(({ signal }) => signal === 0)).toBe(true)
  })

  it('ends when the child is gone, and does not kill the parent or the child', () => {
    const { signals, exits } = tick([200])
    expect(exits).toBe(1)
    expect(signals.some(({ signal }) => signal === 'SIGKILL')).toBe(false)
  })

  it('kills the child with SIGKILL and ends when the parent is gone', () => {
    const { signals, exits } = tick([100])
    expect(signals).toContainEqual({ pid: 200, signal: 'SIGKILL' })
    expect(exits).toBe(1)
  })

  it('ends also when the kill of the child fails', () => {
    const { exits } = tick([100], [200])
    expect(exits).toBe(1)
  })

  it('counts a process that denies the probe as alive', () => {
    const { exits } = tick([], [200, 100])
    expect(exits).toBe(0)
  })
})
