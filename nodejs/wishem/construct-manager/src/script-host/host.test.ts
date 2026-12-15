import { rm } from 'node:fs/promises'
import { InputRefusedError } from '@thrashplay/wishem-hub'
import { ScriptError } from '@thrashplay/wishem-scripts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, COUNT, MODEL, TITLE, context, input, makeScripts, send, untilNone } from './host-test-support.js'

describe('startScriptHost', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []

  const scripts = async (code?: string, sidecar?: string) => {
    const folder = await makeScripts(code, sidecar)
    folders.push(folder)
    return folder
  }

  afterEach(async () => {
    for (const host of hosts.splice(0)) {
      await host.close()
    }
    for (const folder of folders.splice(0)) {
      expect(await untilNone(folder, 9000)).toEqual([])
      await rm(folder, { recursive: true, force: true })
    }
  }, 20_000)

  const open = async (code?: string) => {
    const lines: string[] = []
    const host = await startScriptHost({ folder: await scripts(code), onLine: (line) => lines.push(line) })
    hosts.push(host)
    return { host, lines }
  }

  it('gives ready with the initial part and the input types', async () => {
    const { host } = await open()
    expect(host.pid).toBeGreaterThan(0)
    expect(host.pid).not.toBe(process.pid)
    expect(host.state).toBe('running')
    expect(host.update.id).toBe('update')
    expect(host.update.initial).toMatchObject({ begun: false, version: 1, fault: null })
    expect(host.update.inputs).toEqual(expect.arrayContaining(['update/start', 'update/send', 'update/resume']))
  }, 10_000)

  it('gives the part with the writes for each call', async () => {
    const { host } = await open()
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    expect(started.begun).toBe(true)
    expect(started.started).toEqual([C1])
    const changed = host.update.apply(
      started,
      input('store/set-field', { component: C1, field: TITLE, value: 'B' }),
      context(),
    )
    expect(changed.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, field: COUNT, value: 7 } }])
    const reset = host.update.apply(started, send('reset'), context(MODEL))
    expect(reset.writes).toMatchObject([
      { type: 'set-field', payload: { component: C1, field: TITLE, value: 'reset' } },
    ])
  }, 10_000)

  it('gives the values of update/send to a handler of the script process', async () => {
    const host = await startScriptHost({ folder: await scripts(), startTimeoutMs: 9000, onLine: () => undefined })
    hosts.push(host)
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    const moved = host.update.apply(started, send('move', { x: 3 }), context())
    expect(moved.fault).toBeNull()
    expect(moved.writes).toMatchObject([
      { type: 'set-field', payload: { component: C1, field: COUNT, value: 3 } },
      { type: 'set-field', payload: { component: C1, field: TITLE, value: 'true' } },
    ])
  }, 20_000)

  it('gives a script the entry of a hash from the byte index when the host has byteIndex', async () => {
    const hash = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
    const code = `export default { probe: (_props, context) => ({ count: context.bytes('${hash}')?.width }) }`
    const host = await startScriptHost({ folder: await scripts(code), byteIndex: 'bytes', onLine: () => undefined })
    hosts.push(host)
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    const bytes = { [hash]: { mediaType: 'image/png', size: 75, width: 2, height: 2 } }
    const joined = { read: () => ({ bytes, store: MODEL }) }
    const probed = host.update.apply(started, send('probe'), joined)
    expect(probed.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, field: COUNT, value: 2 } }])
    const missing = host.update.apply(started, send('probe'), context())
    expect(missing.writes).toEqual([])
  }, 10_000)

  it('gives the same part when nothing changes', async () => {
    const { host } = await open()
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    expect(host.update.apply(started, input('update/resume'), context())).toStrictEqual(started)
  }, 10_000)

  it('throws InputRefusedError for an input that the update subsystem refuses', async () => {
    const { host } = await open()
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    expect(() => host.update.apply(started, input('update/send', {}), context())).toThrow(InputRefusedError)
    expect(host.state).toBe('running')
  }, 10_000)

  it('holds a fault of a handler that throws, and stays running', async () => {
    const { host } = await open()
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    const faulted = host.update.apply(started, send('boom'), context())
    expect(faulted.fault).toMatchObject({ script: 'Widget', event: 'boom', message: 'boom' })
    expect(host.state).toBe('running')
  }, 10_000)

  it('gives the lines of the scripts through onLine, from the process of the scripts', async () => {
    const { host, lines } = await open()
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    host.update.apply(started, send('reset'), context())
    // The assertion of the result reports a passed time limit.
    await vi
      .waitFor(
        () => {
          if (lines.length < 3) {
            throw new Error('not yet')
          }
        },
        { timeout: 9000, interval: 50 },
      )
      .catch(() => undefined)
    const pid = lines.find((line) => line.startsWith('pid '))
    expect(pid).toBe(`pid ${host.pid}`)
    expect(host.pid).not.toBe(process.pid)
    expect(lines.filter((line) => line === 'hello')).toHaveLength(2)
    expect(lines.filter((line) => line === `pid ${host.pid}`)).toHaveLength(2)
  }, 10_000)

  it('rejects with a ScriptError for a sidecar with no prop map, and leaves no process', async () => {
    const folder = await scripts(
      undefined,
      JSON.stringify({ componentType: 'ct_11111111-1111-4111-8111-111111111111' }),
    )
    const error = await startScriptHost({ folder }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toMatch(/no prop map/)
    expect(await untilNone(folder, 9000)).toEqual([])
  }, 10_000)

  it('rejects when the start does not end in the limit, and leaves no process', async () => {
    const folder = await scripts('while (true) {}\nexport default {}\n')
    // The default limit of the start is 20 s.
    const begin = Date.now()
    const error = await startScriptHost({ folder, startTimeoutMs: 1000, closeKillMs: 500 }).catch(
      (caught: unknown) => caught,
    )
    const elapsed = Date.now() - begin
    expect(error).toBeInstanceOf(Error)
    expect(elapsed).toBeGreaterThanOrEqual(1000)
    expect(elapsed).toBeLessThan(15_000)
    expect(await untilNone(folder, 9000)).toEqual([])
  }, 40_000)

  it('waits at the hold point until the promise settles', async () => {
    const folder = await scripts()
    let release: () => void = () => undefined
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const first = startScriptHost({ folder, holdStart: hold, onLine: () => undefined })
    let settled = false
    void first.then(
      () => (settled = true),
      () => (settled = true),
    )
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(settled).toBe(false)
    release()
    const host = await first
    hosts.push(host)
    expect(host.state).toBe('running')
  }, 15_000)

  it('ends the process when the hold is rejected', async () => {
    const folder = await scripts()
    const hold = Promise.reject(new Error('held'))
    hold.catch(() => undefined)
    await expect(startScriptHost({ folder, holdStart: hold })).rejects.toThrow('held')
    expect(await untilNone(folder, 9000)).toEqual([])
  }, 10_000)
})
