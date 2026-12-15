import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, UPDATE_RESUME, createUpdate } from './update.js'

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
 * Gives a real hub. A handler of the events `start` and `time/advance` throws while its flag is true.
 */
const build = () => {
  const broken = { start: false, tick: false }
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
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [script] })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  return { hub, controls, broken }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart
const time = (hub: Hub) => hub.read()[TIME_ID] as TimePart
/**
 * Ends the turn, so that each settled promise of the turn has run.
 */
const nextTurn = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  })
const types = (hub: Hub) => hub.record().map((input) => `${input.source}:${input.type}`)

describe('a rewind to a held fault of a tick in the turn of the pause', () => {
  /**
   * Runs one tick that faults. The input `rewind` to that tick queues behind the pause of the port.
   */
  const run = async (sameTurn: boolean) => {
    const { hub, controls, broken } = build()
    const port = attachScripts(hub)
    const late = hub.attach({ id: 'late', kind: 'input' })
    await controls.submit(timeInputs.setRunning(true))
    broken.tick = true
    let rewound: Promise<unknown> = Promise.resolve()
    const stop = late.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/advance') {
        stop()
        if (sameTurn) {
          rewound = late.submit(hubInputs.rewind(event.input.seq))
        }
      }
    })
    const tick = await controls.submit(timeInputs.advance(50))
    if (!sameTurn) {
      await nextTurn()
      await controls.submit(hubInputs.rewind((tick as { seq: number }).seq))
    }
    await rewound
    port.close()
    return hub
  }

  it('pauses the time, as one rewind in its own turn does', async () => {
    const own = await run(false)
    const same = await run(true)
    expect(time(own).running).toBe(false)
    expect(update(own).fault).not.toBeNull()
    expect(time(same)).toEqual(time(own))
    expect(update(same).fault).toEqual(update(own).fault)
    expect(types(same).slice(-4)).toEqual([
      'controls:time/advance',
      'scripts:time/set-running',
      'late:hub/rewind',
      'scripts:time/set-running',
    ])
  })
})

describe('a rewind to before the fault in the turn of the pause', () => {
  /**
   * Runs one tick that faults. The input `rewind` to before the tick queues before the pause of the port (the listener of `late` exists before the port).
   */
  const run = async (sameTurn: boolean) => {
    const { hub, controls, broken } = build()
    const late = hub.attach({ id: 'late', kind: 'input' })
    let rewound: Promise<unknown> = Promise.resolve()
    let before = 0
    const stop = late.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/advance') {
        stop()
        if (sameTurn) {
          rewound = late.submit(hubInputs.rewind(before))
        }
      }
    })
    const port = attachScripts(hub)
    await controls.submit(timeInputs.setRunning(true))
    before = hub.seq
    broken.tick = true
    await controls.submit(timeInputs.advance(50))
    if (!sameTurn) {
      await nextTurn()
      await controls.submit(hubInputs.rewind(before))
    }
    await rewound
    await nextTurn()
    await nextTurn()
    port.close()
    return hub
  }

  it('leaves the time running, as one rewind in its own turn does', async () => {
    const own = await run(false)
    const same = await run(true)
    expect(update(own).fault).toBeNull()
    expect(time(own).running).toBe(true)
    expect(update(same).fault).toBeNull()
    expect(time(same)).toEqual(time(own))
  })
})

describe('a fault that the hub holds at the attach', () => {
  it('gives no call to the listener of the option', async () => {
    const { hub, controls, broken } = build()
    broken.start = true
    attachScripts(hub).close()
    const calls: string[] = []
    const port = attachScripts(hub, { onFault: (fault) => calls.push(fault.event) })
    await controls.submit(timeInputs.setRunning(false))
    port.close()
    expect(calls).not.toContain('start')
  })
})

describe('a rewind or a resume in the turn of a refused start', () => {
  /**
   * Attaches a port on a held fault of `start`. The hub refuses its start. The refusal settles after this turn.
   */
  const attachOnHeldFault = () => {
    const { hub, controls, broken } = build()
    broken.start = true
    attachScripts(hub).close()
    expect(update(hub)).toMatchObject({ begun: false })
    expect(update(hub).fault?.event).toBe('start')
    broken.start = false
    const port = attachScripts(hub)
    return { hub, controls, port }
  }

  it('sends update/start after a rewind to 0 in the turn of the attach', async () => {
    const { hub, controls, port } = attachOnHeldFault()
    expect(update(hub).fault).not.toBeNull()
    await controls.submit(hubInputs.rewind(0))
    port.close()
    expect(update(hub)).toMatchObject({ begun: true, fault: null, started: [C1] })
  })

  it('sends update/start after update/resume in the turn of the attach', async () => {
    const { hub, controls, port } = attachOnHeldFault()
    await controls.submit({ type: UPDATE_RESUME })
    port.close()
    expect(update(hub)).toMatchObject({ begun: true, fault: null, started: [C1] })
  })

  it('sends update/start after a rewind to 0 in the turn of rewinds that a listener queues', async () => {
    const { hub, controls, broken } = build()
    broken.start = true
    const port = attachScripts(hub)
    const first = update(hub).fault?.seq as number
    const stop = controls.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'store/set-field') {
        stop()
        void controls.submit(hubInputs.rewind(0))
        void controls.submit(hubInputs.rewind(first))
      }
    })
    const queued = controls.submit(storeInputs().setField({ component: C1, field: COUNT, value: 1 }))
    broken.start = false
    const again = controls.submit(hubInputs.rewind(0))
    await Promise.all([queued, again])
    port.close()
    expect(update(hub)).toMatchObject({ begun: true, fault: null, started: [C1] })
  })
})
