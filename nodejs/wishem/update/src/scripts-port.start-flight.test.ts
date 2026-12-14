import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary, type ScriptLibrary } from './library.js'
import type { ScriptFault, UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, UPDATE_START, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }] }],
}

const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}

const build = (handlers: LoadedScript['handlers'] = {}) => {
  const script: LoadedScript = { name: 'Thing', code: '', componentType: THING, props: { count: COUNT }, handlers }
  const library = createScriptLibrary({ scripts: [script], digests: { Thing: 'v1' }, digest: 'v1' } satisfies ScriptSet)
  /**
   * While `gate.rejecting` is true, the hub library throws and the hub rejects each input.
   */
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
  return { hub, controls, library, gate }
}

/**
 * The handler `start` throws while `state.broken` is true.
 */
const breaking = () => {
  const state = { broken: true }
  const handlers: LoadedScript['handlers'] = {
    start: () => {
      if (state.broken) {
        throw new Error('boom')
      }
      return undefined
    },
  }
  return { state, handlers }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart
const types = (hub: Hub) => hub.record().map((input) => `${input.source}:${input.type}`)

/**
 * Attaches a port on a held fault of `start`: the hub refuses the start of the port.
 */
const attachOnHeldFault = async () => {
  const { state, handlers } = breaking()
  const { hub, controls } = build(handlers)
  attachScripts(hub).close()
  await flush()
  expect(update(hub)).toMatchObject({ begun: false })
  expect(update(hub).fault?.event).toBe('start')
  const port = attachScripts(hub)
  await flush()
  state.broken = false
  return { hub, controls, port }
}

describe('the start in flight of the scripts port', () => {
  it('sends update/start after Resume when the hub refused the first start', async () => {
    const { hub, controls } = await attachOnHeldFault()
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    expect(update(hub)).toMatchObject({ begun: true, fault: null, started: [C1] })
  })

  it('sends update/start after a rewind to 0 when the hub refused the first start', async () => {
    const { hub, controls } = await attachOnHeldFault()
    await controls.submit(timeInputs.advance(10))
    await controls.submit(hubInputs.rewind(0))
    await flush()
    expect(update(hub)).toMatchObject({ begun: true, fault: null, started: [C1] })
  })
})

/**
 * Closes the port and attaches a new port while the start of the closed port waits in the queue.
 * The start of the closed port applies with the source `scripts` while the new port has a start in flight.
 */
const swapPorts = async (handlers: LoadedScript['handlers'], rejectAfterStart = false) => {
  const { hub, controls, gate } = build(handlers)
  const faults: ScriptFault[] = []
  let first: ReturnType<typeof attachScripts> | undefined
  let step = 0
  let startAppliedBeforeAttach = true
  const stop = controls.subscribe((event) => {
    if (event.type === 'applied' && event.input.type === UPDATE_START && rejectAfterStart) {
      gate.rejecting = true
    }
    if (event.type !== 'applied' || event.input.type !== 'time/set-running') {
      return
    }
    step++
    if (step === 1) {
      void controls.submit(timeInputs.setRunning(false))
      first = attachScripts(hub)
    } else if (step === 2) {
      startAppliedBeforeAttach = types(hub).includes(`scripts:${UPDATE_START}`)
      first?.close()
      attachScripts(hub, { onFault: (fault) => faults.push(fault) })
    }
  })
  await controls.submit(timeInputs.setRunning(false))
  await flush()
  stop()
  gate.rejecting = false
  expect(first).toBeDefined()
  expect(startAppliedBeforeAttach).toBe(false)
  return { hub, controls, faults }
}

describe('the starts in flight when a port replaces another port', () => {
  it('sends update/start after Resume when the hub refused the start of the new port', async () => {
    const { state, handlers } = breaking()
    const { hub, controls, faults } = await swapPorts(handlers)
    expect(types(hub).filter((type) => type === `scripts:${UPDATE_START}`)).toHaveLength(1)
    expect(faults.filter((fault) => fault.event === UPDATE_START)).toHaveLength(1)
    expect(update(hub)).toMatchObject({ begun: false })
    state.broken = false
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    expect(update(hub)).toMatchObject({ begun: true, fault: null })
  })

  it('sends update/start after Resume when the hub rejected the start of the new port', async () => {
    const { state, handlers } = breaking()
    const { hub, controls, faults } = await swapPorts(handlers, true)
    expect(types(hub).filter((type) => type === `scripts:${UPDATE_START}`)).toHaveLength(1)
    expect(faults.filter((fault) => fault.event === UPDATE_START)).toHaveLength(1)
    expect(update(hub)).toMatchObject({ begun: false })
    state.broken = false
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    expect(update(hub)).toMatchObject({ begun: true, fault: null })
  })

  it('sends update/start after a rewind to 0 when the start of the new port applied', async () => {
    const { hub, controls } = await swapPorts({})
    expect(update(hub)).toMatchObject({ begun: true })
    await controls.submit(timeInputs.advance(10))
    await controls.submit(hubInputs.rewind(0))
    await flush()
    expect(update(hub)).toMatchObject({ begun: true, started: [C1] })
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', `scripts:${UPDATE_START}`])
  })
})

describe('the starts in flight of other inputs', () => {
  it('does not count an update/start of another source', async () => {
    const { hub, controls } = build()
    let step = 0
    const stop = controls.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/set-running' && ++step === 1) {
        void controls.submit({ type: UPDATE_START })
        void controls.submit(hubInputs.rewind(0))
        attachScripts(hub)
      }
    })
    await controls.submit(timeInputs.setRunning(false))
    await flush()
    stop()
    expect(update(hub)).toMatchObject({ begun: true })
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', `scripts:${UPDATE_START}`])
  })

  it('does not count an input of the port that is not update/start', async () => {
    const { hub, controls, library } = build()
    const port = attachScripts(hub, { library })
    await flush()
    let step = 0
    const stop = controls.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'hub/rewind' && ++step === 1) {
        void port.reload(library.get(library.latest) as ScriptSet)
        void controls.submit(hubInputs.rewind(0))
      }
    })
    await controls.submit(hubInputs.rewind(0))
    await flush()
    stop()
    expect(update(hub)).toMatchObject({ begun: true })
    expect(types(hub).slice(-3)).toEqual(['scripts:update/reload', 'controls:hub/rewind', `scripts:${UPDATE_START}`])
  })
})

describe('the starts in flight that the hub rejects', () => {
  it('sends update/start after Resume when the hub rejected the first start', async () => {
    const { hub, controls, gate } = build()
    gate.rejecting = true
    const port = attachScripts(hub)
    await flush()
    gate.rejecting = false
    expect(update(hub)).toMatchObject({ begun: false })
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    port.close()
    expect(update(hub)).toMatchObject({ begun: true })
  })

  it('sends update/start after a rewind to 0 in the turn of the rejected first start', async () => {
    const { hub, controls, gate } = build()
    gate.rejecting = true
    const port = attachScripts(hub)
    gate.rejecting = false
    await controls.submit(hubInputs.rewind(0))
    await flush()
    port.close()
    expect(update(hub)).toMatchObject({ begun: true, fault: null })
  })
})
