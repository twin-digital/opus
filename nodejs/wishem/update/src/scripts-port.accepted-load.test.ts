import { createStore, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary, type ScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, createUpdate, createUpdateSubsystem, createWritesStore } from './update.js'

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
 * Gives a real hub with the versions 1, 2, and 3. A handler logs its version and its event. The port has no library.
 * While `gate.rejecting` is true, the library throws and the hub rejects each input.
 */
const build = (withLibrary = false) => {
  const log: string[] = []
  const gate = { rejecting: false, tickFault: false }
  const setOf = (version: number): ScriptSet => {
    const script: LoadedScript = {
      name: 'Thing',
      code: '',
      componentType: THING,
      props: { count: COUNT },
      handlers: {
        start: () => {
          log.push(`v${version}.start`)
          return { count: 100 * version }
        },
        reload: (props) => {
          log.push(`v${version}.reload`)
          return { count: (props.count as number) + 1000 }
        },
        'time/advance': (props) => {
          if (gate.tickFault) {
            throw new Error('tick')
          }
          log.push(`v${version}.tick`)
          return { count: (props.count as number) + version }
        },
      },
    }
    return { scripts: [script], digests: { Thing: `v${version}` }, digest: `v${version}` }
  }
  const library = createScriptLibrary(setOf(1))
  library.add(setOf(2))
  library.add(setOf(3))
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
  const port = attachScripts(hub, withLibrary ? { library } : {})
  return { hub, controls, log, gate, port }
}

type World = ReturnType<typeof build>

const snapshot = ({ hub, log }: World) => {
  const part = hub.read()[UPDATE_ID] as UpdatePart
  return {
    begun: part.begun,
    fault: part.fault?.event ?? null,
    version: part.version,
    error: part.reloadError?.message ?? null,
    running: (hub.read()[TIME_ID] as TimePart).running,
    count: (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT],
    log,
    record: hub.record().map((input) => `${input.source}:${input.type}`),
  }
}

/**
 * Runs the steps in one turn and in own turns. The steps end the turn between two inputs when `own` is true.
 */
const compare = async (steps: (world: World, own: boolean) => Promise<void>) => {
  const run = async (own: boolean) => {
    const world = build()
    await nextTurn()
    await steps(world, own)
    await nextTurn()
    world.port.close()
    return snapshot(world)
  }
  const own = await run(true)
  const same = await run(false)
  return { own, same }
}

describe('a rewind in the turn of a refused or rejected load', () => {
  it('gives the result of own turns for a rewind to 0 in the turn of a refused load', async () => {
    const { own, same } = await compare(async ({ controls, log, port }, own) => {
      await port.reloaded(2, 'v2', [])
      log.length = 0
      const refused = port.reloaded(9, 'v9', [])
      if (own) {
        await nextTurn()
      }
      await controls.submit(hubInputs.rewind(0))
      await refused
    })
    expect(own).toMatchObject({ version: 2, begun: true })
    expect(same).toEqual(own)
  })

  it('runs no handler of the undone code for a rewind and a tick in the turn of a refused load', async () => {
    const { own, same } = await compare(async ({ hub, controls, log, port }, own) => {
      const before = hub.seq
      await port.reloaded(2, 'v2', [])
      log.length = 0
      const refused = port.reloaded(9, 'v9', [])
      if (own) {
        await nextTurn()
      }
      const rewound = controls.submit(hubInputs.rewind(before))
      if (own) {
        await nextTurn()
      }
      const ticked = controls.submit(timeInputs.advance(10))
      await Promise.all([refused, rewound, ticked])
    })
    expect(own.log).toEqual(['v1.start', 'v2.reload', 'v2.tick'])
    expect(same).toEqual(own)
  })

  it('gives the result of own turns for a rewind in the turn of a rejected load', async () => {
    const { own, same } = await compare(async ({ hub, controls, gate, port }, own) => {
      const before = hub.seq
      await controls.submit(timeInputs.advance(10))
      gate.rejecting = true
      const rejected = port.reloaded(3, 'v3', []).catch(() => undefined)
      gate.rejecting = false
      if (own) {
        await nextTurn()
      }
      await controls.submit(hubInputs.rewind(before))
      await rejected
    })
    expect(own).toMatchObject({ version: 3, begun: true })
    expect(same).toEqual(own)
  })
})

describe('the accepted code of the port', () => {
  const types = (hub: Hub) => hub.record().map((input) => `${input.source}:${input.type}`)

  it('does not take a failure of another source as accepted', async () => {
    const { hub, controls, port } = build()
    await nextTurn()
    const before = hub.seq
    await controls.submit({ type: 'update/reload-failed', payload: { message: 'foreign' } })
    expect(await port.reloaded(9, 'v9', [])).toMatchObject({ ok: false })
    await controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect((hub.read()[UPDATE_ID] as UpdatePart).reloadError).toBeNull()
    port.close()
  })

  it('sends only the last load after a load that follows a failure', async () => {
    const { hub, controls, port } = build()
    await nextTurn()
    const before = hub.seq
    await port.reloaded(2, 'v2', [])
    await port.reloadFailed('x')
    await port.reloaded(3, 'v3', [])
    await controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 3, reloadError: null })
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/reload'])
    port.close()
  })

  it('sends the last version of the library when the port loaded nothing', async () => {
    const { hub, controls, port } = build(true)
    await nextTurn()
    await controls.submit(hubInputs.rewind(0))
    await nextTurn()
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 3, digest: 'v3' })
    port.close()
  })
})

describe('a refused load and a rewind in one turn after an accepted load', () => {
  it('gives the result of own turns for a refused load, a rewind, and a refused load', async () => {
    const { own, same } = await compare(async ({ hub, controls, port }, own) => {
      const before = hub.seq
      await port.reloaded(2, 'v2', [])
      const first = port.reloaded(9, 'v9', [])
      if (own) {
        await nextTurn()
      }
      const rewound = controls.submit(hubInputs.rewind(before))
      if (own) {
        await nextTurn()
      }
      const second = port.reloaded(9, 'v9', [])
      await Promise.all([first, rewound, second])
    })
    expect(own.version).toBe(2)
    expect(same).toEqual(own)
  })

  it('gives the result of own turns for a refused load and a failed load in one turn', async () => {
    const { own, same } = await compare(async ({ hub, controls, port }, own) => {
      const before = hub.seq
      await port.reloaded(2, 'v2', [])
      const refused = port.reloaded(9, 'v9', [])
      if (own) {
        await nextTurn()
      }
      const failed = port.reloadFailed('watch')
      await Promise.all([refused, failed])
      await nextTurn()
      await controls.submit(hubInputs.rewind(before))
    })
    expect(own).toMatchObject({ version: 2, error: 'watch' })
    expect(same).toEqual(own)
  })

  it('sends no input of the port after a rewind to the present position', async () => {
    const { hub, controls, port } = build()
    await nextTurn()
    await port.reloaded(2, 'v2', [])
    void port.reloaded(9, 'v9', [])
    await controls.submit(timeInputs.advance(10))
    await nextTurn()
    await controls.submit(hubInputs.rewind(hub.seq))
    await nextTurn()
    const record = hub.record().map((input) => `${input.source}:${input.type}`)
    expect(record.at(-1)).toBe('controls:hub/rewind')
    port.close()
  })
})

describe('the accepted code after more than one rewind', () => {
  it('sends the accepted version after each of two rewinds to before it', async () => {
    const { hub, controls, port } = build()
    await nextTurn()
    const before = hub.seq
    await port.reloaded(2, 'v2', [])
    await port.reloaded(9, 'v9', [])
    await controls.submit(hubInputs.rewind(before))
    await nextTurn()
    await controls.submit(hubInputs.rewind(before))
    await nextTurn()
    port.close()
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 2 })
  })

  it('sends the accepted version after a rewind to a held fault', async () => {
    const { hub, controls, gate, port } = build()
    await nextTurn()
    gate.tickFault = true
    await controls.submit(timeInputs.advance(10))
    const before = hub.seq
    await port.reloaded(2, 'v2', [])
    await controls.submit(hubInputs.rewind(before))
    await nextTurn()
    port.close()
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 2 })
    expect((hub.read()[UPDATE_ID] as UpdatePart).fault).not.toBeNull()
  })
})

describe('a port with a library after a rejected load', () => {
  const run = async (prior: boolean) => {
    const world = build(true)
    const { port } = world
    await nextTurn()
    const before = world.hub.seq
    if (prior) {
      await port.reloaded(2, 'v2', [])
    }
    world.gate.rejecting = true
    await port.reloaded(3, 'v3', []).catch(() => undefined)
    world.gate.rejecting = false
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    port.close()
    return (world.hub.read()[UPDATE_ID] as UpdatePart).version
  }

  it('sends the last loaded version after a rewind with no accepted load', async () => {
    expect(await run(false)).toBe(3)
  })

  it('sends the last loaded version after a rewind with an accepted load', async () => {
    expect(await run(true)).toBe(3)
  })
})

describe('a load of a process that does not run', () => {
  const run = async (runs: boolean) => {
    const world = build()
    const { port } = world
    await nextTurn()
    const before = world.hub.seq
    await port.reloaded(2, 'v2', [])
    world.gate.rejecting = true
    await port.reloaded(3, 'v3', [], () => runs).catch(() => undefined)
    world.gate.rejecting = false
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    port.close()
    return (world.hub.read()[UPDATE_ID] as UpdatePart).version
  }

  it('is not the last load', async () => {
    expect(await run(false)).toBe(2)
  })

  it('is the last load when its process runs', async () => {
    expect(await run(true)).toBe(3)
  })
})

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const C_GEN = 'c_11111111-1111-4111-8111-111111111111'
const C_SPR = 'c_22222222-2222-4222-8222-222222222222'
const E_SPR = 'e_22222222-2222-4222-8222-222222222222'

/**
 * Gives a hub whose reload of the version 2 is refused: the target of the reference is removed.
 */
const refusedWorld = async () => {
  const workbench: Model = {
    assets: [],
    definitions: [
      {
        id: GENERATOR,
        label: 'Generator',
        fields: [
          {
            id: TARGET,
            label: 'target',
            type: 'component',
            requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
          },
          { id: PROMPT, label: 'prompt', type: 'string' },
        ],
      },
    ],
    entities: [
      {
        id: E1,
        enabled: true,
        components: [{ id: C_GEN, type: GENERATOR, enabled: true, fields: { [TARGET]: C_SPR } }],
      },
    ],
  }
  const product: Model = {
    assets: [],
    definitions: [
      { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: [{ id: E_SPR, enabled: true, components: [{ id: C_SPR, type: SPRITE, enabled: true, fields: {} }] }],
  }
  const setOf = (label: string, handlers: LoadedScript['handlers']): ScriptSet => ({
    scripts: [
      { name: 'Generator', code: '', componentType: GENERATOR, props: { target: TARGET, prompt: PROMPT }, handlers },
    ],
    digests: { Generator: label },
    digest: label,
  })
  const library = createScriptLibrary(setOf('v1', {}))
  const store = createStore({ model: workbench })
  const productStore = createStore({ id: 'product', model: product })
  const update = createUpdateSubsystem({ store, library, targets: [productStore], invalidReference: 'refuse' })
  const hub: Hub = createHub({
    subsystems: [
      createTime(),
      update,
      createWritesStore(store),
      createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
    ],
    checkpointInterval: 1000,
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const port = attachScripts(hub)
  await nextTurn()
  const good = hub.seq
  await input.submit({ type: 'product/remove-component', payload: { component: C_SPR } })
  const version = library.add(setOf('v2', { reload: () => ({ through: { target: { image: H1 } } }) }))
  return { hub, input, port, good, version }
}

describe('a refused reload that a rewind repairs', () => {
  it('sends the refused load again after a rewind to before the cause', async () => {
    const { hub, input, port, good, version } = await refusedWorld()
    expect(await port.reloaded(version, 'v2', ['Generator'])).toMatchObject({ ok: false })
    await input.submit(hubInputs.rewind(good))
    await nextTurn()
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 2, digest: 'v2', fault: null })
    port.close()
  })

  it('sends the refused load and then the failure again after a failed load', async () => {
    const { hub, input, port, good, version } = await refusedWorld()
    expect(await port.reloaded(version, 'v2', ['Generator'])).toMatchObject({ ok: false })
    await port.reloadFailed('watch')
    await input.submit(hubInputs.rewind(good))
    await nextTurn()
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 2, reloadError: { message: 'watch' } })
    port.close()
  })
})
