import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs, type TimePart, TIME_ID } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary, type ScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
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

const setOf = (digest: string): ScriptSet => {
  const script: LoadedScript = { name: 'Thing', code: '', componentType: THING, props: { count: COUNT }, handlers: {} }
  return { scripts: [script], digests: { Thing: digest }, digest }
}

/**
 * Gives a real hub whose library holds the versions 1, 2, and 3. The port has no library, as the port of a host that keeps
 * its own library. While `gate.rejecting` is true, the library throws and the hub rejects each input.
 */
const build = () => {
  const library = createScriptLibrary(setOf('v1'))
  library.add(setOf('v2'))
  library.add(setOf('v3'))
  const gate = { rejecting: false }
  const guarded: ScriptLibrary = {
    get latest() {
      return library.latest
    },
    get: (version) => {
      if (gate.rejecting) {
        throw new Error('library')
      }
      return library.get(version)
    },
    add: (set) => library.add(set),
  }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library: guarded })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  const port = attachScripts(hub)
  return { hub, controls, port, gate }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart
const ticks = (hub: Hub) => (hub.read()[TIME_ID] as TimePart).ticks

/**
 * Applies the version 2, and then one more tick. Gives the sequence number before the load.
 */
const loadVersion2 = async ({ hub, controls, port }: ReturnType<typeof build>) => {
  await controls.submit(timeInputs.advance(10))
  const before = hub.seq
  expect(await port.reloaded(2, 'v2', ['Thing'])).toMatchObject({ ok: true })
  await controls.submit(timeInputs.advance(10))
  expect(update(hub)).toMatchObject({ version: 2, digest: 'v2' })
  expect(ticks(hub)).toBe(2)
  return before
}

describe('the code that the port restores after a refused load', () => {
  it('keeps the last accepted load when the hub refuses a later load', async () => {
    const world = build()
    const before = await loadVersion2(world)
    const { hub, controls, port } = world
    expect(await port.reloaded(9, 'v9', [])).toMatchObject({ ok: false })
    await controls.submit(hubInputs.rewind(before))
    expect(ticks(hub)).toBe(1)
    expect(update(hub)).toMatchObject({ version: 2, digest: 'v2' })
  })

  it('keeps the last accepted load when the hub rejects a later load', async () => {
    const world = build()
    const before = await loadVersion2(world)
    const { hub, controls, port, gate } = world
    gate.rejecting = true
    await expect(port.reloaded(9, 'v9', [])).rejects.toThrow('library')
    gate.rejecting = false
    await controls.submit(hubInputs.rewind(before))
    expect(ticks(hub)).toBe(1)
    expect(update(hub)).toMatchObject({ version: 2, digest: 'v2' })
  })

  it('keeps the message of the last failed load when the hub refuses a later load', async () => {
    const world = build()
    const { hub, controls, port } = world
    await controls.submit(timeInputs.advance(10))
    const before = hub.seq
    await port.reloadFailed('syntax')
    await controls.submit(timeInputs.advance(10))
    expect(update(hub).reloadError?.message).toBe('syntax')
    expect(await port.reloaded(9, 'v9', [])).toMatchObject({ ok: false })
    await controls.submit(hubInputs.rewind(before))
    expect(ticks(hub)).toBe(1)
    expect(update(hub).reloadError?.message).toBe('syntax')
  })

  it('restores the accepted load after a rewind in the turn of a refused load', async () => {
    const world = build()
    const before = await loadVersion2(world)
    const { hub, controls, port } = world
    const refused = port.reloaded(9, 'v9', [])
    await controls.submit(hubInputs.rewind(before))
    expect(await refused).toMatchObject({ ok: false })
    expect(ticks(hub)).toBe(1)
    expect(update(hub)).toMatchObject({ version: 2, digest: 'v2' })
  })

  it('restores an accepted load that queues behind a rewind', async () => {
    const world = build()
    const before = await loadVersion2(world)
    const { hub, controls, port } = world
    const late = hub.attach({ id: 'late', kind: 'input' })
    const stop = late.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/advance') {
        stop()
        void late.submit(hubInputs.rewind(before))
        void port.reloaded(3, 'v3', ['Thing'])
      }
    })
    await controls.submit(timeInputs.advance(10))
    expect(ticks(hub)).toBe(1)
    expect(update(hub)).toMatchObject({ version: 3, digest: 'v3' })
  })
})
