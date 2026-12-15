import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary, type ScriptLibrary } from './library.js'
import type { ScriptFault, UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, UPDATE_RELOAD, UPDATE_START, createUpdate } from './update.js'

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
 * Ends the turn, so that each settled promise of the turn has run.
 */
const nextTurn = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  })

/**
 * Gives a real hub. While `gate.refusing` is true, the library gives a set with another digest, and the hub refuses
 * each input. While `gate.rejecting` is true, the library throws, and the hub rejects each input.
 * A handler of the events `start` and `time/advance` throws while its flag in `broken` is true.
 */
const build = () => {
  const broken = { start: false, tick: false }
  const gate = { refusing: false, rejecting: false }
  const script: LoadedScript = {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: {
      start: () => {
        if (broken.start) {
          throw new Error('start boom')
        }
        return undefined
      },
      'time/advance': () => {
        if (broken.tick) {
          throw new Error('tick boom')
        }
        return undefined
      },
    },
  }
  const library = createScriptLibrary({ scripts: [script], digests: { Thing: 'v1' }, digest: 'v1' })
  library.add({ scripts: [script], digests: { Thing: 'v2' }, digest: 'v2' })
  const guarded: ScriptLibrary = {
    get latest() {
      return library.latest
    },
    get: (version) => {
      if (gate.rejecting) {
        throw new Error('library')
      }
      const set = library.get(version)
      return gate.refusing && set !== undefined ? ({ ...set, digest: 'other' } satisfies ScriptSet) : set
    },
    add: (set) => library.add(set),
  }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library: guarded })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  return { hub, controls, broken, gate }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart
const types = (hub: Hub) => hub.record().map((input) => `${input.source}:${input.type}`)
const starts = (hub: Hub) => types(hub).filter((type) => type === `scripts:${UPDATE_START}`)

/**
 * Attaches a port while the hub refuses (or rejects) its start. The listener ends a loop of starts after 5 faults.
 */
const attachRefused = (world: ReturnType<typeof build>, mode: 'refusing' | 'rejecting' = 'refusing') => {
  const faults: ScriptFault[] = []
  world.gate[mode] = true
  const port = attachScripts(world.hub, {
    onFault: (fault) => {
      faults.push(fault)
      if (faults.length >= 5) {
        world.gate.refusing = false
        world.gate.rejecting = false
      }
    },
  })
  world.gate[mode] = false
  return { port, faults }
}

describe('the retry of a start that the hub refuses or rejects', () => {
  it('sends no second start when no rewind and no resume applied', async () => {
    const world = build()
    const { port, faults } = attachRefused(world)
    await nextTurn()
    port.close()
    expect(faults).toHaveLength(1)
    expect(starts(world.hub)).toHaveLength(0)
  })

  it('sends one second start after a resume, and no third start when the hub refuses it', async () => {
    const world = build()
    const { port, faults } = attachRefused(world)
    void world.controls.submit(timeInputs.setRunning(true))
    world.gate.refusing = true
    await nextTurn()
    port.close()
    expect(faults).toHaveLength(2)
    expect(update(world.hub)).toMatchObject({ begun: false })
  })

  it('sends one second start after a resume, and no third start when the hub rejects it', async () => {
    const world = build()
    const { port, faults } = attachRefused(world, 'rejecting')
    void world.controls.submit(timeInputs.setRunning(true))
    world.gate.rejecting = true
    await nextTurn()
    world.gate.rejecting = false
    port.close()
    expect(faults).toHaveLength(2)
    expect(update(world.hub)).toMatchObject({ begun: false })
  })

  it('sends no second start when another input began the part', async () => {
    const world = build()
    const { port } = attachRefused(world)
    void world.controls.submit(timeInputs.setRunning(true))
    void world.controls.submit({ type: UPDATE_START })
    await nextTurn()
    port.close()
    expect(update(world.hub)).toMatchObject({ begun: true })
    expect(starts(world.hub)).toHaveLength(0)
  })

  it('sends no second start when a fault is held after the rewind and the resume', async () => {
    const world = build()
    const { port, faults } = attachRefused(world)
    void world.controls.submit(hubInputs.rewind(0))
    world.broken.start = true
    void world.controls.submit({ type: UPDATE_START })
    await nextTurn()
    port.close()
    expect(update(world.hub).fault?.event).toBe('start')
    expect(faults.map((fault) => fault.script)).toEqual(['Thing', 'update'])
    expect(starts(world.hub)).toHaveLength(0)
  })

  it('sends no second start after the port closed', async () => {
    const world = build()
    const { port, faults } = attachRefused(world)
    void world.controls.submit(hubInputs.rewind(0))
    port.close()
    await nextTurn()
    expect(faults).toHaveLength(1)
    expect(update(world.hub)).toMatchObject({ begun: false })
  })

  it('sends no second start after the hub stopped', async () => {
    const world = build()
    const { port, faults } = attachRefused(world)
    void world.controls.submit(hubInputs.rewind(0))
    world.hub.stop()
    await nextTurn()
    port.close()
    expect(faults).toHaveLength(1)
  })
})

describe('the pause that the hub refuses or rejects', () => {
  /**
   * Runs a tick that faults. The hub settles the pause of the port with the gate in the mode.
   */
  const run = async (mode: 'refusing' | 'rejecting') => {
    const world = build()
    const port = attachScripts(world.hub)
    const late = world.hub.attach({ id: 'late', kind: 'input' })
    await world.controls.submit(timeInputs.setRunning(true))
    world.broken.tick = true
    const stop = late.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/advance') {
        stop()
        world.gate[mode] = true
      }
    })
    await world.controls.submit(timeInputs.advance(50))
    world.gate[mode] = false
    await nextTurn()
    expect((world.hub.read()[TIME_ID] as TimePart).running).toBe(true)
    await world.controls.submit(storeInputs().setField({ component: C1, field: COUNT, value: 1 }))
    await nextTurn()
    port.close()
    return world.hub
  }

  it('pauses again after the hub refused a pause', async () => {
    const hub = await run('refusing')
    expect((hub.read()[TIME_ID] as TimePart).running).toBe(false)
    expect(types(hub).filter((type) => type === 'scripts:time/set-running')).toHaveLength(1)
  })

  it('pauses again after the hub rejected a pause', async () => {
    const hub = await run('rejecting')
    expect((hub.read()[TIME_ID] as TimePart).running).toBe(false)
  })
})

describe('the accepted load of the port', () => {
  it('does not take a load of another source as accepted', async () => {
    const world = build()
    const port = attachScripts(world.hub)
    await nextTurn()
    const before = world.hub.seq
    await world.controls.submit({ type: UPDATE_RELOAD, payload: { version: 2, digest: 'v2' } })
    expect(await port.reloaded(9, 'v9', [])).toMatchObject({ ok: false })
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect(update(world.hub)).toMatchObject({ version: 1 })
    port.close()
  })
})
