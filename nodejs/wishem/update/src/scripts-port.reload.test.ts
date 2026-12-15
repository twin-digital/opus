import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, startClock, timeInputs, type ClockTimer } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { ScriptFault, UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }] }],
}

/**
 * Lets the queued inputs of the ports run.
 */
const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}

const setOf = (label: string, handlers: LoadedScript['handlers'] = {}): ScriptSet => ({
  scripts: [{ name: 'Thing', code: '', componentType: THING, props: { count: COUNT }, handlers }],
  digests: { Thing: label },
  digest: label,
})

const adds = (by: number): LoadedScript['handlers'] => ({
  'time/advance': (props) => ({ count: (props.count as number) + by }),
})

const build = (first: ScriptSet) => {
  const library = createScriptLibrary(first)
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  return { hub, controls, library }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart
const types = (hub: Hub) => hub.record().map((input) => `${input.source}:${input.type}`)
const count = (hub: Hub) => (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]
const seqOf = (hub: Hub, type: string) => hub.record().find((input) => input.type === type)?.seq as number

describe('the reload of the scripts port', () => {
  it('sends update/reload after update/start, with the new version and digest', async () => {
    const { hub, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    const result = await port.reload(setOf('d2'))
    expect(result).toEqual({ ok: true, version: 2, changed: ['Thing'] })
    expect(types(hub)).toEqual(['scripts:update/start', 'scripts:update/reload'])
    expect(hub.record()[1]?.payload).toEqual({ version: 2, digest: 'd2' })
    expect(update(hub)).toMatchObject({ version: 2, digest: 'd2' })
    expect(library.latest).toBe(2)
  })

  it('numbers two reloads in a row 2 and 3, in order', async () => {
    const { hub, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    const first = port.reload(setOf('d2'))
    const next = port.reload(setOf('d3'))
    expect(await first).toMatchObject({ version: 2 })
    expect(await next).toMatchObject({ version: 3 })
    expect(hub.record().map((input) => (input.payload as { version?: number } | undefined)?.version)).toEqual([
      undefined,
      2,
      3,
    ])
  })

  it('adds no version for a set with no changed script after a failed load, and clears the error', async () => {
    const { hub, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    await port.reloadFailed('Thing.ts: broken')
    expect(update(hub).reloadError).toMatchObject({ message: 'Thing.ts: broken' })
    const result = await port.reload(setOf('d1'))
    expect(result).toEqual({ ok: true, version: 1, changed: [] })
    expect(library.latest).toBe(1)
    expect(update(hub)).toMatchObject({ version: 1, reloadError: null })
    expect(hub.record().at(-1)?.payload).toEqual({ version: 1, digest: 'd1' })
  })

  it('makes a set without a script a new version that lists the removed script', async () => {
    const thing = { name: 'Thing', code: '', componentType: THING, props: { count: COUNT }, handlers: {} }
    const other = {
      name: 'Other',
      code: '',
      componentType: 'ct_99999999-9999-4999-8999-999999999999',
      props: {},
      handlers: {},
    }
    const { hub, library } = build({ scripts: [thing, other], digests: { Other: 'o', Thing: 't' }, digest: 'd1' })
    const port = attachScripts(hub, { library })
    const result = await port.reload({ scripts: [thing], digests: { Thing: 't' }, digest: 'd2' })
    expect(result).toEqual({ ok: true, version: 2, changed: ['Other'] })
    expect(update(hub)).toMatchObject({ version: 2, digest: 'd2' })
  })

  it('refuses a reload of a port with no library', async () => {
    const { hub } = build(setOf('d1'))
    const port = attachScripts(hub)
    expect(await port.reload(setOf('d2'))).toMatchObject({ ok: false, reason: 'invalid' })
    expect(types(hub)).toEqual(['scripts:update/start'])
  })

  it('gives a fault of the start to onFault together with the option library', async () => {
    const { hub, library } = build(
      setOf('d1', {
        start: () => {
          throw new Error('startboom')
        },
      }),
    )
    const faults: ScriptFault[] = []
    attachScripts(hub, { library, onFault: (fault) => faults.push(fault) })
    await flush()
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ script: 'Thing', event: 'start', message: 'startboom' })
  })
})

describe('the current code after a rewind', () => {
  it('sends update/reload with the last version after a step back across a reload, before a tick of the clock', async () => {
    const { hub, controls, library } = build(setOf('d1', adds(1)))
    const port = attachScripts(hub, { library })
    await flush()
    let tick = (): void => undefined
    let clockNow = 0
    const timer: ClockTimer = {
      start: (callback) => {
        tick = callback
        return () => undefined
      },
    }
    const clock = startClock(controls, { timer, now: () => clockNow })
    await controls.submit(timeInputs.setRunning(true))
    clockNow = 50
    tick()
    await flush()
    expect(count(hub)).toBe(1)
    const before = seqOf(hub, 'time/advance') - 1
    await port.reload(setOf('d2', adds(10)))
    expect(update(hub).version).toBe(2)
    await controls.submit(hubInputs.rewind(before))
    expect(update(hub)).toMatchObject({ version: 2, digest: 'd2' })
    clockNow = 100
    tick()
    await flush()
    clock.stop()
    expect(types(hub).slice(-3)).toEqual(['controls:hub/rewind', 'scripts:update/reload', 'controls:time/advance'])
    expect(count(hub)).toBe(10)
  })

  it('sends update/reload-failed again after a rewind to a state before a failed load', async () => {
    const { hub, controls, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    await controls.submit(timeInputs.setRunning(true))
    const before = hub.seq
    await port.reloadFailed('Thing.ts: broken')
    await controls.submit(hubInputs.rewind(before))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/reload-failed'])
    expect(update(hub).reloadError).toMatchObject({ message: 'Thing.ts: broken' })
  })

  it('sends update/reload with the last version after a rewind to a position between a failure and its correction', async () => {
    const { hub, controls, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    await port.reloadFailed('Thing.ts: broken')
    const between = hub.seq
    await port.reload(setOf('d1'))
    expect(update(hub).reloadError).toBeNull()
    await controls.submit(hubInputs.rewind(between))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/reload'])
    expect(update(hub)).toMatchObject({ version: 1, reloadError: null })
  })

  it('sends update/reload and then the message after a rewind to a state before a reload that fails', async () => {
    const { hub, controls, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    await controls.submit(timeInputs.setRunning(true))
    const before = hub.seq
    await port.reload(setOf('d2'))
    await port.reloadFailed('Thing.ts: broken')
    await controls.submit(hubInputs.rewind(before))
    await flush()
    expect(types(hub).slice(-3)).toEqual([
      'controls:hub/rewind',
      'scripts:update/reload',
      'scripts:update/reload-failed',
    ])
    expect(update(hub)).toMatchObject({ version: 2, reloadError: { message: 'Thing.ts: broken' } })
  })

  it('sends update/reload and then update/start after a rewind to the position 0 across a reload', async () => {
    const { hub, controls, library } = build(setOf('d1'))
    const port = attachScripts(hub, { library })
    await port.reload(setOf('d2'))
    await controls.submit(hubInputs.rewind(0))
    await flush()
    expect(types(hub).slice(-3)).toEqual(['controls:hub/rewind', 'scripts:update/reload', 'scripts:update/start'])
    expect(update(hub)).toMatchObject({ version: 2, begun: true })
  })

  it('sends no input after a rewind with no reload', async () => {
    const { hub, controls, library } = build(setOf('d1'))
    attachScripts(hub, { library })
    await controls.submit(timeInputs.setRunning(true))
    await controls.submit(timeInputs.advance(50))
    await controls.submit(hubInputs.rewind(seqOf(hub, 'update/start')))
    await flush()
    expect(types(hub).at(-1)).toBe('controls:hub/rewind')
  })

  it('sends no input after a rewind for a port with no library', async () => {
    const { hub, controls } = build(setOf('d1'))
    attachScripts(hub)
    await controls.submit(timeInputs.setRunning(true))
    await controls.submit(hubInputs.rewind(seqOf(hub, 'update/start')))
    await flush()
    expect(types(hub).at(-1)).toBe('controls:hub/rewind')
  })
})
