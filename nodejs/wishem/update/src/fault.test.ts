import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_START, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const COLOR = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const E2 = 'e_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C3 = 'c_33333333-3333-4333-8333-333333333333'

const BLUE = '#1d4ed8'
const BLACK = '#000000'

type Handlers = LoadedScript['handlers']

const thing = (id: string, flags: { enabled?: boolean } = {}) => ({
  id,
  type: THING,
  enabled: true,
  ...flags,
  fields: { [COUNT]: 0, [COLOR]: BLUE },
})

const model = (flags: { c2?: boolean } = {}): Model => ({
  assets: [],
  definitions: [
    {
      id: THING,
      label: 'Thing',
      fields: [
        { id: COUNT, label: 'count', type: 'number' },
        { id: COLOR, label: 'color', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [thing(C1), thing(C2, flags.c2 === undefined ? {} : { enabled: flags.c2 })],
    },
  ],
})

const script = (handlers: Handlers, name = 'Color'): LoadedScript => ({
  name,
  code: '',
  componentType: THING,
  props: { count: COUNT, color: COLOR },
  handlers,
})

const begin = async (handlers: Handlers, start: Model = model(), options: { begin?: boolean } = {}) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: start }), scripts: [script(handlers)] })],
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  if (options.begin !== false) {
    await input.submit({ type: UPDATE_START })
  }
  const store = () => hub.read().store as Model
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  const time = () => hub.read()[TIME_ID] as TimePart
  const field = (component: string, id: string) =>
    store()
      .entities.flatMap((entity) => entity.components)
      .find((candidate) => candidate.id === component)?.fields[id]
  return {
    hub,
    input,
    store,
    update,
    time,
    field,
    tick: () => input.submit(timeInputs.advance(50)),
    resume: () => input.submit(timeInputs.setRunning(true)),
  }
}

const throwAt =
  (component: string, error: () => unknown): Handlers['time/advance'] =>
  (_props, { self }) => {
    if (self.component === component) {
      throw error()
    }
    return undefined
  }

describe('the fault of a handler', () => {
  it('records a throw at a tick, keeps the store, and counts the tick', async () => {
    const { tick, store, update, time } = await begin({
      'time/advance': (_props, { self }) => {
        if (self.component === C2) {
          throw new Error('boom')
        }
        return { count: 5 }
      },
    })
    const before = store()
    const result = await tick()
    expect(result.ok).toBe(true)
    expect(time().ticks).toBe(1)
    expect(store()).toBe(before)
    expect(update().writes).toEqual([])
    expect(update().fault).toEqual({
      script: 'Color',
      event: 'time/advance',
      entity: E1,
      component: C2,
      message: 'boom',
      seq: 2,
    })
    expect(update().begun).toBe(true)
    expect(update().started).toEqual([C1, C2])
  })

  it('gives the code of a thrown error in the message', async () => {
    const { input, update } = await begin(
      {
        start: () => {
          throw Object.assign(new Error('boom'), { code: 'E_TEST' })
        },
      },
      model(),
      { begin: false },
    )
    const result = await input.submit({ type: UPDATE_START })
    expect(result.ok).toBe(true)
    expect(update().fault?.message).toBe('E_TEST: boom')
    expect(update().fault?.event).toBe('start')
  })

  it('keeps begun false and started empty at a fault of update/start, with an empty missed', async () => {
    const { input, update } = await begin(
      {
        start: () => {
          throw new Error('boom')
        },
      },
      model(),
      { begin: false },
    )
    await input.submit({ type: UPDATE_START })
    expect(update().begun).toBe(false)
    expect(update().started).toEqual([])
    expect(update().missed).toEqual({ live: [], changed: {}, reloaded: [], corrected: [] })
  })

  it('records a value of the wrong type, and the store does not change', async () => {
    const { tick, store, update } = await begin({ 'time/advance': () => ({ count: 'x' as unknown as number }) })
    const before = store()
    await tick()
    expect(store()).toBe(before)
    expect(update().fault?.message).toContain('count')
    expect(update().fault?.message).toContain('number')
  })

  it('records a prop that the map does not hold', async () => {
    const { tick, update } = await begin({ 'time/advance': () => ({ missing: 1 }) })
    await tick()
    expect(update().fault?.message).toBe('The prop "missing" is not in the prop map.')
  })

  it('records a result that is not an object', async () => {
    const { tick, update } = await begin({ 'time/advance': () => 5 as never })
    await tick()
    expect(update().fault?.message).toBe('The handler gives no object.')
  })

  it('keeps no write of an earlier handler of the same input', async () => {
    const { tick, store, update, field } = await begin({
      'time/advance': (_props, { self }) => {
        if (self.component === C2) {
          throw new Error('late')
        }
        return { count: 7 }
      },
    })
    const before = store()
    await tick()
    expect(store()).toBe(before)
    expect(field(C1, COUNT)).toBe(0)
    expect(update().writes).toEqual([])
  })

  it('applies the input of the store at a fault of changed', async () => {
    const { input, field, update } = await begin({
      changed: () => {
        throw new Error('bad')
      },
    })
    const result = await input.submit(storeInputs().setField({ component: C1, field: COLOR, value: BLACK }))
    expect(result.ok).toBe(true)
    expect(field(C1, COLOR)).toBe(BLACK)
    expect(update().fault).toMatchObject({ event: 'changed', component: C1, message: 'bad' })
  })

  it('keeps missed.live and missed.changed at the fault', async () => {
    const { input, update } = await begin({
      changed: (_props, { self }) => {
        if (self.component === C2) {
          throw new Error('bad')
        }
        return undefined
      },
    })
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    expect(update().missed).toEqual({ live: [C1, C2], changed: { [C2]: ['color'] }, reloaded: [], corrected: [] })
  })

  it('leaves a component that was not live out of missed.live', async () => {
    const { tick, update } = await begin({ 'time/advance': throwAt(C1, () => new Error('x')) }, model({ c2: false }))
    await tick()
    expect(update().missed).toEqual({ live: [C1], changed: {}, reloaded: [], corrected: [] })
  })

  it('gives a fault of null after a rewind to a state before the fault', async () => {
    const { tick, input, update } = await begin({ 'time/advance': throwAt(C1, () => new Error('x')) })
    await tick()
    const faulted = update()
    expect(faulted.fault).not.toBeNull()
    await input.submit(hubInputs.rewind(1))
    expect(update().fault).toBeNull()
    expect(update().missed).toBeNull()
    expect(update().begun).toBe(true)
    expect(update().started).toEqual([C1, C2])
    expect(update().fault).not.toEqual(faulted.fault)
  })
})

describe('a held fault', () => {
  const held = async (handlers: Handlers = {}, start: Model = model()) => {
    let broken = true
    const harness = await begin(
      {
        ...handlers,
        'time/advance': (_props, context) => {
          if (broken && context.self.component === C1) {
            throw new Error('boom')
          }
          return undefined
        },
      },
      start,
    )
    await harness.tick()
    return { ...harness, repair: () => (broken = false) }
  }

  it('drops a removed started component that is not in missed.live', async () => {
    let broken = false
    const { input, tick, update } = await begin({
      'time/advance': (_props, { self }) => {
        if (broken && self.component === C1) {
          throw new Error('boom')
        }
        return undefined
      },
    })
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    broken = true
    await tick()
    expect(update().started).toContain(C2)
    expect(update().missed?.live).not.toContain(C2)
    await input.submit(storeInputs().removeComponent({ component: C2 }))
    expect(update().started).not.toContain(C2)
  })

  it('refuses a tick, and the time does not change', async () => {
    const { tick, time, update } = await held()
    const result = await tick()
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(JSON.stringify(result.ok ? [] : result.problems)).toContain(
      'A fault of the script Color holds the construct.',
    )
    expect(time().ticks).toBe(1)
    expect(update().fault).not.toBeNull()
  })

  it('applies an input of the store, runs no handler, and keeps the change in missed', async () => {
    const calls: string[] = []
    const { input, field, update } = await held({ changed: (_props, { self }) => void calls.push(self.component) })
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    expect(field(C2, COLOR)).toBe(BLACK)
    expect(calls).toEqual([])
    expect(update().missed?.changed).toEqual({ [C2]: ['color'] })
  })

  it('keeps one name for two changes of one prop', async () => {
    const { input, update } = await held()
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: '#ffffff' }))
    expect(update().missed?.changed).toEqual({ [C2]: ['color'] })
  })

  it('keeps the fault at a pause (running false)', async () => {
    const { input, update } = await held()
    await input.submit(timeInputs.setRunning(false))
    expect(update().fault).not.toBeNull()
  })

  it('clears the fault and missed at Resume, and the next tick runs the handlers', async () => {
    const { resume, repair, tick, update, field } = await held({})
    repair()
    await resume()
    expect(update().fault).toBeNull()
    expect(update().missed).toBeNull()
    const result = await tick()
    expect(result.ok).toBe(true)
    expect(field(C1, COUNT)).toBe(0)
  })

  it('keeps the same part for a clear when nothing is held', async () => {
    const { input, update } = await begin({})
    const before = update()
    await input.submit(timeInputs.setRunning(true))
    expect(update()).toBe(before)
  })
})

describe('the held events at the clear', () => {
  interface Seen {
    event: string
    component: string
    color?: unknown
    detail?: unknown
  }

  const watching = (extra: Handlers = {}) => {
    const seen: Seen[] = []
    const record =
      (event: string): Handlers['start'] =>
      (props, { self, event: eventOf }) => {
        seen.push({ event, component: self.component, color: props.color, detail: eventOf })
        return undefined
      }
    const handlers: Handlers = {
      start: record('start'),
      enable: record('enable'),
      disable: record('disable'),
      changed: record('changed'),
      ...extra,
    }
    return { seen, handlers }
  }

  const heldWith = async (start: Model = model(), extra: Handlers = {}, disableC2 = false) => {
    const watch = watching(extra)
    let broken = true
    const harness = await begin(
      {
        ...watch.handlers,
        'time/advance': (_props, context) => {
          if (broken && context.self.component === C1) {
            throw new Error('boom')
          }
          return undefined
        },
      },
      start,
    )
    if (disableC2) {
      await harness.input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    }
    watch.seen.length = 0
    await harness.tick()
    return {
      ...harness,
      seen: watch.seen,
      repair: () => (broken = false),
    }
  }

  it('gives changed with the new props for a field that changed while the fault was held', async () => {
    const { input, resume, repair, seen } = await heldWith()
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    repair()
    await resume()
    expect(seen).toEqual([
      { event: 'changed', component: C2, color: BLACK, detail: { type: 'changed', props: ['color'] } },
    ])
  })

  it('gives disable to a component that was disabled while the fault was held, and applies its write', async () => {
    const { input, resume, repair, seen, field } = await heldWith(model(), {
      disable: (_props, { self }) => ({ count: self.component === C2 ? 99 : 0 }),
    })
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    expect(field(C2, COUNT)).toBe(0)
    repair()
    await resume()
    expect(seen).toEqual([])
    expect(field(C2, COUNT)).toBe(99)
  })

  it('records the disable event in the handler', async () => {
    const { input, resume, repair, seen } = await heldWith()
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    repair()
    await resume()
    expect(seen).toEqual([{ event: 'disable', component: C2, color: BLUE, detail: { type: 'disable' } }])
  })

  it('gives enable, not start, to a started component that was enabled while the fault was held', async () => {
    const { input, resume, repair, seen } = await heldWith(model(), {}, true)
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: true }))
    repair()
    await resume()
    expect(seen.map(({ event, component }) => `${event}:${component}`)).toEqual([`enable:${C2}`])
  })

  it('gives start to a component that an input added while the fault was held', async () => {
    const { input, resume, repair, seen, update } = await heldWith()
    await input.submit(storeInputs().addEntity({ id: E2, components: [thing(C3)] }))
    expect(seen).toEqual([])
    repair()
    await resume()
    expect(seen.map(({ event, component }) => `${event}:${component}`)).toEqual([`start:${C3}`])
    expect(update().started).toEqual([C1, C2, C3])
  })

  it('gives no event to a component that was disabled and enabled again while the fault was held', async () => {
    const { input, resume, repair, seen } = await heldWith()
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: true }))
    repair()
    await resume()
    expect(seen).toEqual([])
  })

  it('gives at most one event for each component, in the model order', async () => {
    const { input, resume, repair, seen } = await heldWith()
    await input.submit(storeInputs().setField({ component: C1, field: COLOR, value: BLACK }))
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    repair()
    await resume()
    expect(seen.map(({ event, component }) => `${event}:${component}`)).toEqual([`changed:${C1}`, `changed:${C2}`])
  })

  it('keeps missed when a handler of a held event faults at the clear', async () => {
    const { input, resume, update } = await heldWith(model(), {
      changed: () => {
        throw new Error('again')
      },
    })
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    const missed = update().missed
    // The broken handler of the held tick stays broken: the tick handler is not run at the clear.
    await resume()
    expect(update().fault).toMatchObject({ event: 'changed', component: C2, message: 'again' })
    expect(update().missed).toEqual(missed)
  })

  it('sends no event at the clear when begun is false, and begun stays false', async () => {
    const { seen, handlers } = watching({
      start: () => {
        throw new Error('boom')
      },
    })
    const { input, resume, update } = await begin(handlers, model(), { begin: false })
    await input.submit({ type: UPDATE_START })
    await input.submit(storeInputs().setField({ component: C2, field: COLOR, value: BLACK }))
    await resume()
    expect(seen).toEqual([])
    expect(update().fault).toBeNull()
    expect(update().begun).toBe(false)
    expect(update().started).toEqual([])
  })
})

describe('a component that gets a different type', () => {
  const OTHER = 'ct_22222222-2222-4222-8222-222222222222'

  const retypedModel = (): Model => {
    const start = model()
    return {
      assets: [],
      definitions: [...start.definitions, { ...start.definitions[0], id: OTHER, label: 'Other' }],
      entities: [{ id: E1, enabled: true, components: [{ ...thing(C1), type: OTHER }, thing(C2)] }],
    }
  }

  const harness = async () => {
    const seen: string[] = []
    const flags = { colorBroken: false, otherBroken: false }
    const log =
      (name: string): Handlers['start'] =>
      (_props, { self }) => {
        seen.push(`${name}:${self.component}`)
        return undefined
      }
    const color: Handlers = {
      start: log('Color.start'),
      enable: log('Color.enable'),
      disable: log('Color.disable'),
      changed: log('Color.changed'),
      'time/advance': (_props, { self }) => {
        if (flags.colorBroken && self.component === C2) {
          throw new Error('held')
        }
        return undefined
      },
    }
    const other: Handlers = {
      start: (props, context) => {
        if (flags.otherBroken) {
          throw new Error('bad')
        }
        return log('Other.start')(props, context)
      },
    }
    const hub = createHub({
      subsystems: [
        createTime(),
        ...createUpdate({
          store: createStore({ model: model() }),
          scripts: [
            script(color),
            { name: 'Other', code: '', componentType: OTHER, props: { count: COUNT, color: COLOR }, handlers: other },
          ],
        }),
      ],
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: UPDATE_START })
    seen.length = 0
    return {
      flags,
      seen,
      tick: () => input.submit(timeInputs.advance(50)),
      resume: () => input.submit(timeInputs.setRunning(true)),
      update: () => hub.read()[UPDATE_ID] as UpdatePart,
      retype: () => input.submit(storeInputs().replaceModel(retypedModel())),
    }
  }

  it('gives start to the new type, nothing to the old type, and keeps the component started', async () => {
    const { retype, seen, update } = await harness()
    const result = await retype()
    expect(result.ok).toBe(true)
    expect(seen).toEqual([`Other.start:${C1}`])
    expect(update().started).toEqual([C1, C2])
  })

  it('leaves the retyped component out of missed at a fault of the same input, and gives it start at the clear', async () => {
    const { flags, retype, resume, seen, update } = await harness()
    flags.otherBroken = true
    await retype()
    expect(update().fault).toMatchObject({ script: 'Other', event: 'start', component: C1 })
    expect(update().missed).toEqual({ live: [C2], changed: {}, reloaded: [], corrected: [] })
    flags.otherBroken = false
    await resume()
    expect(update().fault).toBeNull()
    expect(seen).toEqual([`Other.start:${C1}`])
    expect(update().started).toEqual([C1, C2])
  })

  it('leaves the retyped component out of missed while a fault is held, and gives it start at the clear', async () => {
    const { flags, tick, retype, resume, seen, update } = await harness()
    flags.colorBroken = true
    await tick()
    expect(update().fault).toMatchObject({ script: 'Color', component: C2 })
    expect(update().missed).toEqual({ live: [C1, C2], changed: {}, reloaded: [], corrected: [] })
    await retype()
    expect(seen).toEqual([])
    expect(update().missed).toEqual({ live: [C2], changed: {}, reloaded: [], corrected: [] })
    expect(update().started).toEqual([C2])
    flags.colorBroken = false
    await resume()
    expect(update().fault).toBeNull()
    expect(seen).toEqual([`Other.start:${C1}`])
    expect(update().started).toEqual([C1, C2])
  })
})
