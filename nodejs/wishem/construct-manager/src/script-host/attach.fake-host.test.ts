import type { Hub, HubEvent, SubmitResult } from '@thrashplay/wishem-hub'
import type { StoreWrite } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachScriptHost } from './attach.js'
import type { AttachScriptHostOptions } from './attach.js'
import type { HostScanMessage, ScriptHost } from './host.js'

type StartMode = 'applies' | 'hangs' | 'refuses'

const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve)
  })

const WRITE: StoreWrite = { type: 'set-field', script: 'S', payload: { component: 'c1', field: 'f1', value: 1 } }

/**
 * A hub with a part `update` and ports that record their use.
 */
const fakeHub = (mode: StartMode = 'applies') => {
  const part = { writes: [] as readonly StoreWrite[], fault: null, begun: false, version: 1, digest: 'd' }
  const state = { update: part }
  const listeners = new Map<string, Set<(event: HubEvent) => void>>()
  const attachedIds: string[] = []
  const closedIds: string[] = []
  const submitted: { type: string }[] = []
  const hub = { status: 'running', seq: 0 }
  const emit = (id: string, input: { type: string; source: string; seq: number }): void => {
    for (const listener of listeners.get(id) ?? []) {
      listener({ type: 'applied', input: { ...input, payload: null } })
    }
  }
  Object.assign(hub, {
    read: () => state,
    attach: ({ id }: { id: string }) => {
      attachedIds.push(id)
      listeners.set(id, new Set())
      return {
        read: () => state,
        subscribe: (listener: (event: HubEvent) => void) => {
          listeners.get(id)?.add(listener)
          return () => listeners.get(id)?.delete(listener)
        },
        submit: (input: { type: string }): Promise<SubmitResult> => {
          submitted.push(input)
          if (input.type !== 'update/start') {
            return Promise.reject(new Error('The hub failed.'))
          }
          if (mode === 'hangs') {
            return new Promise(() => undefined)
          }
          if (mode === 'refuses') {
            return Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'The start is refused.' }] })
          }
          emit('script-host', { type: 'update/start', source: 'scripts', seq: 1 })
          return Promise.resolve({ ok: true, seq: 1 })
        },
        close: () => {
          closedIds.push(id)
        },
      }
    },
  })
  return { hub: hub as unknown as Hub, part, emit, attachedIds, closedIds, submitted, state, raw: hub }
}

/**
 * A host that keeps its listeners and the results of the scans.
 */
const fakeHost = () => {
  const scans = new Set<(scan: HostScanMessage) => void>()
  const lines = new Set<(line: string) => void>()
  const downs = new Set<(message: string) => void>()
  const refusals = new Set<() => void>()
  const scanned = vi.fn()
  const keep =
    <T>(set: Set<T>) =>
    (listener: T) => {
      set.add(listener)
      return () => set.delete(listener)
    }
  const host = {
    onScan: keep(scans),
    onWatchLine: keep(lines),
    onDown: keep(downs),
    onRefused: keep(refusals),
    scanned,
    isCurrentScan: () => true,
    tasks: { execute: () => Promise.resolve({ result: undefined }) },
  } as unknown as ScriptHost
  return {
    host,
    scanned,
    sizes: () => [scans.size, lines.size, downs.size, refusals.size],
    scan: (scan: HostScanMessage) => {
      for (const listener of scans) {
        listener(scan)
      }
    },
    line: (line: string) => {
      for (const listener of lines) {
        listener(line)
      }
    },
    down: (message: string) => {
      for (const listener of downs) {
        listener(message)
      }
    },
  }
}

describe('attachScriptHost with a fake hub and a fake host', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const attach = (mode: StartMode = 'applies', options: AttachScriptHostOptions = {}) => {
    const hub = fakeHub(mode)
    const host = fakeHost()
    const lines: string[] = []
    const result = { done: false }
    const attaching = attachScriptHost(hub.hub, host.host, { onLine: (line) => lines.push(line), ...options }).then(
      (attached) => {
        result.done = true
        return attached
      },
    )
    attaching.catch(() => undefined)
    return { hub, host, lines, result, attaching }
  }

  it('does not resolve for an update/start of another source, and resolves for the one of the scripts', async () => {
    const { hub, result } = attach('hangs')
    await settle()
    hub.emit('script-host', { type: 'update/start', source: 'page', seq: 1 })
    await settle()
    expect(result.done).toBe(false)
    hub.emit('script-host', { type: 'update/start', source: 'scripts', seq: 2 })
    await settle()
    expect(result.done).toBe(true)
  })

  it('prints the writes of a part one time, also when later inputs leave the part as it is', async () => {
    const { hub, lines, attaching } = attach()
    await attaching
    hub.part.writes = [WRITE]
    hub.emit('script-host', { type: 'store/set-field', source: 'page', seq: 5 })
    hub.emit('script-host', { type: 'time/tick', source: 'clock', seq: 6 })
    expect(lines).toEqual(['wishem: the script S set f1 of c1 (input 5, store/set-field)'])
  })

  it('prints each line with console.log when it has no line function', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const hub = fakeHub()
    const host = fakeHost()
    await attachScriptHost(hub.hub, host.host)
    host.line('hello')
    expect(log).toHaveBeenCalledWith('wishem: hello')
    expect(error).not.toHaveBeenCalled()
  })

  it('answers a scan that the hub fails with the message of the failure', async () => {
    const { host, attaching } = attach()
    await attaching
    host.scan({ scan: 3, version: 2, digest: 'd2', changed: [] })
    await settle()
    expect(host.scanned).toHaveBeenCalledWith(3, {
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'The hub failed.' }],
    })
  })

  it('resolves when the host goes down before update/start is applied, and prints the stop', async () => {
    const { host, lines, result } = attach('hangs')
    await settle()
    expect(result.done).toBe(false)
    host.down('The process ended.')
    await settle()
    expect(result.done).toBe(true)
    expect(lines).toEqual([
      'wishem: the workbench scripts stopped: The process ended. Restart the workbench to run scripts again.',
    ])
  })

  it('resolves when the hub refuses update/start, and prints the fault', async () => {
    const { lines, result } = attach('refuses')
    await settle()
    expect(result.done).toBe(true)
    expect(lines).toEqual(['wishem: the script update failed at the event update/start: The start is refused.'])
  })

  it('attaches the scripts port only after the hold of the start', async () => {
    let release: () => void = () => undefined
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const { hub, result } = attach('applies', { holdScriptsStart: hold })
    await settle()
    expect(hub.attachedIds).toEqual(['script-host'])
    expect(result.done).toBe(false)
    release()
    await settle()
    expect(hub.attachedIds).toEqual(['script-host', 'task-runner', 'task-runner-reader', 'scripts'])
    expect(result.done).toBe(true)
  })

  it('releases the listeners and the observer, and throws, when the attach of the scripts fails', async () => {
    let release: () => void = () => undefined
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const { hub, host, attaching } = attach('applies', { holdScriptsStart: hold })
    hub.raw.status = 'stopped'
    release()
    await expect(attaching).rejects.toThrow('The hub is not running.')
    expect(host.sizes()).toEqual([0, 0, 0, 0])
    expect(hub.closedIds.toSorted()).toEqual(['script-host', 'task-runner', 'task-runner-reader'])
  })

  describe('after close', () => {
    it('removes each listener of the host', async () => {
      const { host, attaching } = attach()
      const attached = await attaching
      expect(host.sizes()).toEqual([1, 1, 1, 1])
      attached.close()
      expect(host.sizes()).toEqual([0, 0, 0, 0])
    })

    it('answers no scan, prints no watch line, and prints no stop', async () => {
      const onScan = vi.fn()
      const { host, lines, attaching } = attach('applies', { onScan })
      const attached = await attaching
      attached.close()
      host.scan({ scan: 1, version: 2, digest: 'd2', changed: [] })
      host.line('late')
      host.down('late stop')
      await settle()
      expect(onScan).not.toHaveBeenCalled()
      expect(host.scanned).not.toHaveBeenCalled()
      expect(lines).toEqual([])
    })

    it('closes the port of the observer, the ports of the task runner, and the scripts port', async () => {
      const { hub, attaching } = attach()
      const attached = await attaching
      attached.close()
      expect(hub.closedIds.toSorted()).toEqual(['script-host', 'scripts', 'task-runner', 'task-runner-reader'])
    })
  })
})
