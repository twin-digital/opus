import type { Model } from '@thrashplay/wishem-core'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { InputRefusedError, createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const OTHER = 'ct_22222222-2222-4222-8222-222222222222'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const TICKS = 'fld_22222222-2222-4222-8222-222222222222'
const NOW = 'fld_33333333-3333-4333-8333-333333333333'
const MS = 'fld_44444444-4444-4444-8444-444444444444'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const E2 = 'e_22222222-2222-4222-8222-222222222222'
const E3 = 'e_33333333-3333-4333-8333-333333333333'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C3 = 'c_33333333-3333-4333-8333-333333333333'

const component = (id: string, type: string, fields: Record<string, number>) => ({ id, type, enabled: true, fields })
const entityOf = (id: string, components: ReturnType<typeof component>[]) => ({ id, enabled: true, components })
const fieldsOf = (entity: Model['entities'][number] | undefined, type: string) =>
  entity?.components.find((candidate) => candidate.type === type)?.fields

const model = (count = 0): Model => ({
  assets: [],
  definitions: [
    {
      id: COUNTER,
      label: 'Counter',
      fields: [
        { id: COUNT, label: 'count', type: 'number' },
        { id: TICKS, label: 'ticks', type: 'number' },
        { id: NOW, label: 'now', type: 'number' },
        { id: MS, label: 'ms', type: 'number' },
      ],
    },
    { id: OTHER, label: 'Other', fields: [{ id: COUNT, label: 'count', type: 'number' }] },
  ],
  entities: [
    entityOf(E1, [component(C1, COUNTER, { [COUNT]: count, [TICKS]: 0, [NOW]: 0, [MS]: 0 })]),
    entityOf(E2, [component(C2, COUNTER, { [COUNT]: count, [TICKS]: 0, [NOW]: 0, [MS]: 0 })]),
    entityOf(E3, [component(C3, OTHER, { [COUNT]: 100 })]),
  ],
})

const tickInput = { seq: 7, source: 'src', type: 'time/advance', payload: { ms: 50 } }
const timeContext = { read: () => ({ [TIME_ID]: { ticks: 1, now: 50 }, store: model() }) }

const spyStore = () => {
  const store = createStore({ model: model() })
  const apply = vi.fn(store.apply)
  return { store: { ...store, apply }, apply }
}

const addOneScript: LoadedScript = {
  name: 'AddOne',
  code: '',
  componentType: COUNTER,
  props: { count: COUNT },
  handlers: { 'time/advance': (props) => ({ count: (props.count as number) + 1 }) },
}

const setup = (
  scripts: LoadedScript[],
  options: { count?: number; id?: string; time?: boolean; reverse?: boolean } = {},
) => {
  const start = model(options.count)
  const store = createStore({
    model: options.reverse === true ? { ...start, entities: [...start.entities].reverse() } : start,
    ...(options.id === undefined ? {} : { id: options.id }),
  })
  const subsystems: ModelSubsystem[] = [
    ...(options.time === false ? [] : [createTime()]),
    ...createUpdate({ store, scripts }),
  ]
  const hub = createHub({ subsystems })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read().store as Model
  const counts = () => part().entities.map((entity) => fieldsOf(entity, COUNTER)?.[COUNT])
  return { hub, input, part, counts, subsystems }
}

describe('createUpdate: the store', () => {
  it('has the ID and the first part of the store, and adds time/advance', () => {
    const store = createStore({ model: model() })
    const [update, wrapped] = createUpdate({ store })
    expect(update.id).toBe('update')
    expect(wrapped.id).toBe('store')
    expect(wrapped.initial).toBe(store.initial)
    expect(wrapped.inputs).toEqual([
      ...store.inputs,
      'time/advance',
      'time/set-running',
      'update/start',
      'update/reload',
      'update/reload-failed',
      'update/send',
      'update/resume',
      'tasks/result',
    ])
    expect(update.inputs).toEqual(wrapped.inputs)
  })

  it('wraps a store with the ID product', async () => {
    const { hub, input, subsystems } = setup([addOneScript], { id: 'product' })
    expect(subsystems[1]?.id).toBe('update')
    expect(subsystems[2]?.id).toBe('product')
    expect(subsystems[2]?.inputs).toEqual([
      'product/replace-model',
      'product/add-entity',
      'product/remove-entity',
      'product/set-field',
      'product/clear-field',
      'product/add-reference',
      'product/remove-reference',
      'product/set-entity-enabled',
      'product/set-component-enabled',
      'product/add-asset',
      'product/remove-asset',
      'product/set-asset-enabled',
      'product/set-asset-name',
      'product/set-entity-name',
      'product/add-component-type',
      'product/remove-component-type',
      'product/add-field',
      'product/remove-field',
      'product/set-component-type-label',
      'product/set-field-label',
      'product/add-component',
      'product/remove-component',
      'product/replace-definitions',
      'product/write-fields',
      'time/advance',
      'time/set-running',
      'update/start',
      'update/reload',
      'update/reload-failed',
      'update/send',
      'update/resume',
      'tasks/result',
    ])
    expect(subsystems[1]?.inputs).toEqual(subsystems[2]?.inputs)
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(fieldsOf((hub.read().product as Model).entities[0], COUNTER)?.[COUNT]).toBe(1)
  })

  it('applies an input of the store', async () => {
    const { input, counts } = setup([])
    const result = await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 9 }))
    expect(result).toMatchObject({ ok: true })
    expect(counts()).toEqual([9, 0, undefined])
  })

  it('declares store/clear-field and applies it to its store', async () => {
    const { input, counts, subsystems } = setup([])
    expect(subsystems[2]?.inputs).toContain('store/clear-field')
    const result = await input.submit(storeInputs().clearField({ component: C1, field: COUNT }))
    expect(result).toMatchObject({ ok: true })
    expect(counts()).toEqual([undefined, 0, undefined])
  })

  it('refuses an input of the store that the store refuses', async () => {
    const { input, part } = setup([])
    const before = part()
    const result = await input.submit(storeInputs().setField({ component: 'c_missing', field: COUNT, value: 9 }))
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(part()).toBe(before)
  })
})

describe('createUpdate: faults', () => {
  it('refuses the tick when there is no part time', async () => {
    const { input, part } = setup([addOneScript], { time: false })
    const before = part()
    const result = await input.submit(timeInputs.advance(50))
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    const problems = result.ok ? [] : result.problems
    expect(problems[0]?.path).toEqual(['time'])
    expect(problems[0]?.message).toContain('time')
    expect(part()).toBe(before)
  })

  it('refuses the tick when the part time has no numbers ticks and now', () => {
    const [update] = createUpdate({ store: createStore({ model: model() }) })
    const input = { seq: 1, source: 's', type: 'time/advance', payload: { ms: 50 } }
    for (const time of [null, 'x', {}, { ticks: 1 }, { now: 1 }]) {
      expect(() => update.apply(update.initial, input, { read: () => ({ time }) })).toThrow(/time/)
    }
  })
})

describe('createUpdate: scripts', () => {
  const COUNTER_PROPS = { count: COUNT, ticks: TICKS, now: NOW, ms: MS }
  type Handlers = LoadedScript['handlers']
  const script = (name: string, componentType: string, props: Record<string, string>, handlers: Handlers) =>
    ({ name, code: '', componentType, props, handlers }) satisfies LoadedScript
  const counterScript = (handlers: Handlers, name = 'Counter') => script(name, COUNTER, COUNTER_PROPS, handlers)
  const otherScript = (handlers: Handlers, name = 'Other') => script(name, OTHER, { count: COUNT }, handlers)
  const addOneHandler: Handlers = {
    'time/advance': (props) => ({ count: (props.count as number) + 1 }),
  }

  /**
   * Entities with the counters: one array of `[component, count]` for each entity.
   */
  const counters = (...entities: [string, [string, number, { enabled?: boolean }?][], { enabled?: boolean }?][]) =>
    ({
      ...model(),
      entities: entities.map(([id, components, flags]) => ({
        id,
        enabled: true,
        ...flags,
        components: components.map(([cid, count, componentFlags]) => ({
          ...component(cid, COUNTER, { [COUNT]: count }),
          ...componentFlags,
        })),
      })),
    }) satisfies Model

  const begin = async (scripts: LoadedScript[], start: Model = model(), options: { begin?: boolean } = {}) => {
    const store = createStore({ model: start })
    const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store, scripts })] })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    if (options.begin !== false) {
      await input.submit({ type: 'update/start' })
    }
    const part = () => hub.read().store as Model
    const update = () => hub.read()[UPDATE_ID] as UpdatePart
    const counts = () => part().entities.flatMap((entity) => entity.components.map((c) => c.fields[COUNT]))
    const tick = (ms = 50) => input.submit(timeInputs.advance(ms))
    return { hub, input, part, update, counts, tick }
  }

  describe('the part update', () => {
    it('is the first part before any input', () => {
      const [update] = createUpdate({ store: createStore({ model: model() }) })
      expect(update.initial).toEqual({
        begun: false,
        started: [],
        fault: null,
        missed: null,
        writes: [],
        version: 1,
        digest: '',
        reloadError: null,
        marks: [],
        taskResult: null,
        waiting: [],
      })
    })

    it('holds the started components after update/start, also of a type with no script', async () => {
      const base = model()
      const start: Model = {
        ...base,
        entities: base.entities.map((entity) =>
          entity.id === E2 ?
            { ...entity, components: entity.components.map((c) => ({ ...c, enabled: false })) }
          : entity,
        ),
      }
      const { update } = await begin([counterScript({})], start)
      expect(update()).toMatchObject({ begun: true, started: [C1, C3] })
    })

    it('drops a removed component from started', async () => {
      const { input, update } = await begin([counterScript({})])
      expect(update().started).toEqual([C1, C2, C3])
      await input.submit(storeInputs().removeEntity(E1))
      expect(update().started).toEqual([C2, C3])
    })
  })

  describe('a tick', () => {
    it('keeps the parts store and update when no handler writes', async () => {
      const { hub, tick, part, update } = await begin([])
      const before = { store: part(), update: update() }
      await tick()
      expect(part()).toBe(before.store)
      expect(update()).toBe(before.update)
      expect((hub.read()[TIME_ID] as TimePart).ticks).toBe(1)
    })

    it('keeps the part store when a handler returns its props, nothing, or an empty object', async () => {
      const { tick, part, update } = await begin([
        counterScript({ 'time/advance': (props) => ({ count: props.count as number }) }),
        otherScript({ 'time/advance': () => undefined }),
      ])
      const before = part()
      await tick()
      expect(part()).toBe(before)
      expect(update().writes).toEqual([])
    })

    it('runs no handler before update/start, and counts the tick', async () => {
      const calls: string[] = []
      const { hub, tick, part } = await begin(
        [counterScript({ 'time/advance': () => void calls.push('x') })],
        model(),
        {
          begin: false,
        },
      )
      const before = part()
      await tick()
      expect(calls).toEqual([])
      expect(part()).toBe(before)
      expect((hub.read()[TIME_ID] as TimePart).ticks).toBe(1)
    })

    it('gives ticks, now, and ms of the event', async () => {
      const { tick, part } = await begin([
        counterScript({
          'time/advance': (_props, { event }) =>
            event.type === 'time/advance' ? { ticks: event.ticks, now: event.now, ms: event.ms } : undefined,
        }),
      ])
      await tick(50)
      await tick(50)
      expect(part().entities[0]?.components[0]?.fields).toMatchObject({ [TICKS]: 2, [NOW]: 100, [MS]: 50 })
    })

    it('refuses the tick when there is no part time', async () => {
      const hub = createHub({
        subsystems: [
          ...createUpdate({ store: createStore({ model: model() }), scripts: [counterScript(addOneHandler)] }),
        ],
      })
      const input = hub.attach({ id: 'input', kind: 'input' })
      hub.start()
      const result = await input.submit(timeInputs.advance(50))
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
      expect(result.ok ? [] : result.problems[0]?.path).toEqual(['time'])
    })

    it('gives ms 0 when the payload has no number ms', () => {
      const seen: number[] = []
      const [update] = createUpdate({
        store: createStore({ model: model() }),
        scripts: [
          counterScript({
            'time/advance': (_props, { event }) => void (event.type === 'time/advance' && seen.push(event.ms)),
          }),
        ],
      })
      const started = {
        begun: true,
        started: [C1],
        fault: null,
        missed: null,
        writes: [],
        version: 1,
        digest: '',
        reloadError: null,
        marks: [],
        taskResult: null,
        waiting: [],
      }
      for (const payload of [{}, undefined, null, { ms: 'x' }]) {
        update.apply(started, { ...tickInput, payload }, timeContext)
      }
      expect(seen.filter((ms) => ms !== 0)).toEqual([])
      expect(seen.length).toBeGreaterThanOrEqual(4)
    })

    it('reads the current part of the store and the new part time', () => {
      const [update] = createUpdate({
        store: createStore({ model: model() }),
        scripts: [
          counterScript({
            'time/advance': (props, { event }) =>
              event.type === 'time/advance' ? { count: (props.count as number) * 1000 + event.ticks } : undefined,
          }),
        ],
      })
      const started = {
        begun: true,
        started: [C1, C2, C3],
        fault: null,
        missed: null,
        writes: [],
        version: 1,
        digest: '',
        reloadError: null,
        marks: [],
        taskResult: null,
        waiting: [],
      }
      const current = model(7)
      const next = update.apply(started, tickInput, {
        read: () => ({ [TIME_ID]: { ticks: 9, now: 450 }, store: current }),
      })
      expect(next.writes.map((write) => write.payload)).toEqual([
        { component: C1, field: COUNT, value: 7009 },
        { component: C2, field: COUNT, value: 7009 },
      ])
    })
  })

  describe('the order', () => {
    it('runs the components in the order of the entities and of their components', async () => {
      const calls: string[] = []
      const { tick } = await begin(
        [counterScript({ 'time/advance': (_props, { self }) => void calls.push(self.component) })],
        counters(
          [
            E1,
            [
              [C1, 0],
              [C2, 0],
            ],
          ],
          [E2, [[C3, 0]]],
        ),
      )
      await tick()
      expect(calls).toEqual([C1, C2, C3])
    })

    it('runs the script of the first component before the script of the second on one entity', async () => {
      const calls: string[] = []
      const start: Model = {
        ...model(),
        entities: [entityOf(E1, [component(C1, OTHER, { [COUNT]: 0 }), component(C2, COUNTER, { [COUNT]: 0 })])],
      }
      const { tick } = await begin(
        [
          counterScript({ 'time/advance': () => void calls.push('Counter') }),
          otherScript({ 'time/advance': () => void calls.push('Other') }),
        ],
        start,
      )
      await tick()
      expect(calls).toEqual(['Other', 'Counter'])
    })

    it('runs one time for each of two components of one type in one entity', async () => {
      const { tick, counts } = await begin(
        [counterScript(addOneHandler)],
        counters([
          E1,
          [
            [C1, 0],
            [C2, 10],
          ],
        ]),
      )
      await tick()
      expect(counts()).toEqual([1, 11])
    })

    it('gives a handler the writes of the handlers before it', async () => {
      const seen: unknown[] = []
      const { tick, counts } = await begin(
        [
          counterScript({
            'time/advance': (_props, { self, component: lookup }) => {
              if (self.component === C1) {
                return { count: 5 }
              }
              seen.push(lookup(C1)?.props?.count)
              return undefined
            },
          }),
        ],
        counters([E1, [[C1, 0]]], [E2, [[C2, 0]]]),
      )
      await tick()
      expect(seen).toEqual([5])
      expect(counts()).toEqual([5, 0])
    })
  })

  describe('enabled', () => {
    it('gives no event to a disabled component', async () => {
      const { tick, counts } = await begin(
        [counterScript(addOneHandler)],
        counters([
          E1,
          [
            [C1, 0],
            [C2, 10, { enabled: false }],
          ],
        ]),
      )
      await tick()
      expect(counts()).toEqual([1, 10])
    })

    it('gives no event to the components of a disabled entity, and keeps the part store', async () => {
      const { tick, counts, part } = await begin(
        [counterScript(addOneHandler)],
        counters([E1, [[C1, 5]], { enabled: false }]),
      )
      const before = part()
      await tick()
      expect(counts()).toEqual([5])
      expect(part()).toBe(before)
    })

    it('gives time/advance again after the entity is enabled again, with enable and no start', async () => {
      const calls: string[] = []
      const { tick, counts, input } = await begin(
        [
          counterScript({
            ...addOneHandler,
            start: () => void calls.push('start'),
            enable: () => void calls.push('enable'),
          }),
        ],
        counters([E1, [[C1, 5]]]),
      )
      await input.submit(storeInputs().setEntityEnabled({ entity: E1, enabled: false }))
      await tick()
      await tick()
      expect(counts()).toEqual([5])
      await input.submit(storeInputs().setEntityEnabled({ entity: E1, enabled: true }))
      await tick()
      expect(counts()).toEqual([6])
      expect(calls).toEqual(['start', 'enable'])
    })
  })

  describe('start', () => {
    const starts = () => {
      const calls: string[] = []
      return {
        calls,
        scripts: [counterScript({ start: (_props, { self }) => void calls.push(self.component) })],
      }
    }

    it('runs start for each enabled component at update/start, in the model order', async () => {
      const { calls, scripts } = starts()
      await begin(
        scripts,
        counters(
          [
            E1,
            [
              [C1, 0],
              [C2, 0],
            ],
          ],
          [E2, [[C3, 0]]],
        ),
      )
      expect(calls).toEqual([C1, C2, C3])
    })

    it('runs start for a component that an input adds, and for no other', async () => {
      const { calls, scripts } = starts()
      const { input } = await begin(scripts, counters([E1, [[C1, 0]]]))
      calls.length = 0
      await input.submit(
        storeInputs().addEntity({
          id: E2,
          enabled: true,
          components: [{ id: C2, type: COUNTER, enabled: true, fields: { [COUNT]: 0 } }],
        }),
      )
      expect(calls).toEqual([C2])
    })

    it('runs start, not enable, for a component that is disabled at the start and enabled later', async () => {
      const calls: string[] = []
      const { input } = await begin(
        [
          counterScript({
            start: () => void calls.push('start'),
            enable: () => void calls.push('enable'),
          }),
        ],
        counters([E1, [[C1, 0, { enabled: false }]]]),
      )
      expect(calls).toEqual([])
      await input.submit(storeInputs().setComponentEnabled({ component: C1, enabled: true }))
      expect(calls).toEqual(['start'])
    })

    it('runs start again for a component that leaves and comes back', async () => {
      const { calls, scripts } = starts()
      const { input } = await begin(scripts, counters([E1, [[C1, 0]]]))
      await input.submit(storeInputs().removeEntity(E1))
      calls.length = 0
      await input.submit(
        storeInputs().addEntity({
          id: E1,
          enabled: true,
          components: [{ id: C1, type: COUNTER, enabled: true, fields: { [COUNT]: 0 } }],
        }),
      )
      expect(calls).toEqual([C1])
    })
  })

  describe('enable and disable', () => {
    const colorScript = (calls: string[]) =>
      counterScript({
        disable: (_props, { self }) => {
          calls.push(`disable:${self.component}`)
          return { count: 99 }
        },
        enable: (_props, { self }) => void calls.push(`enable:${self.component}`),
      })

    it('runs disable for a disabled component and applies its write', async () => {
      const calls: string[] = []
      const { input, counts } = await begin([colorScript(calls)], counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setComponentEnabled({ component: C1, enabled: false }))
      expect(calls).toEqual([`disable:${C1}`])
      expect(counts()).toEqual([99])
    })

    it('runs disable for each component of a disabled entity, in their order', async () => {
      const calls: string[] = []
      const { input } = await begin(
        [colorScript(calls)],
        counters([
          E1,
          [
            [C1, 1],
            [C2, 2],
          ],
        ]),
      )
      await input.submit(storeInputs().setEntityEnabled({ entity: E1, enabled: false }))
      expect(calls).toEqual([`disable:${C1}`, `disable:${C2}`])
    })

    it('runs enable, not start, when a started component is enabled again', async () => {
      const calls: string[] = []
      const { input } = await begin([colorScript(calls)], counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setComponentEnabled({ component: C1, enabled: false }))
      await input.submit(storeInputs().setComponentEnabled({ component: C1, enabled: true }))
      expect(calls).toEqual([`disable:${C1}`, `enable:${C1}`])
    })

    it('runs nothing for a component that was disabled when its entity is disabled', async () => {
      const calls: string[] = []
      const { input } = await begin([colorScript(calls)], counters([E1, [[C1, 1, { enabled: false }]]]))
      await input.submit(storeInputs().setEntityEnabled({ entity: E1, enabled: false }))
      expect(calls).toEqual([])
    })
  })

  describe('changed', () => {
    const watch = () => {
      const events: unknown[] = []
      const scripts = [
        counterScript({
          changed: (props, { event }) => void events.push({ event, count: props.count }),
          'time/advance': (props) => ({ count: (props.count as number) + 1 }),
        }),
      ]
      return { events, scripts }
    }

    it('runs changed with the names of the changed props and the new props', async () => {
      const { events, scripts } = watch()
      const { input } = await begin(scripts, counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 8 }))
      expect(events).toEqual([{ event: { type: 'changed', props: ['count'] }, count: 8 }])
    })

    it('gives a frozen changed event with a frozen list of props', async () => {
      const { events, scripts } = watch()
      const { input } = await begin(scripts, counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 8 }))
      const event = (events[0] as { event: { props: readonly string[] } }).event
      expect(Object.isFrozen(event)).toBe(true)
      expect(Object.isFrozen(event.props)).toBe(true)
    })

    it('gives a changed handler the frozen component of an asset from assetComponent', async () => {
      const A = 'a_11111111-1111-4111-8111-111111111111'
      const seen: { result: unknown; frozen: boolean }[] = []
      const script = counterScript({
        changed: (_props, context) => {
          const result = context.assetComponent(A, OTHER)
          seen.push({ result, frozen: Object.isFrozen(result) && Object.isFrozen(result?.fields) })
        },
      })
      const start: Model = {
        ...counters([E1, [[C1, 1]]]),
        assets: [{ id: A, enabled: true, components: [component(C3, OTHER, { [COUNT]: 5 })] }],
      }
      const { input } = await begin([script], start)
      await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 8 }))
      expect(seen).toEqual([{ result: { id: C3, asset: A, componentType: OTHER, fields: { count: 5 } }, frozen: true }])
    })

    it('runs no changed for the same value', async () => {
      const { events, scripts } = watch()
      const { input } = await begin(scripts, counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 1 }))
      expect(events).toEqual([])
    })

    it('runs no changed for a disabled component', async () => {
      const { events, scripts } = watch()
      const { input } = await begin(scripts, counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setComponentEnabled({ component: C1, enabled: false }))
      await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 8 }))
      expect(events).toEqual([])
    })

    it('runs no changed for an unmapped field', async () => {
      const { events, scripts } = watch()
      const only = [{ ...scripts[0], props: { ticks: TICKS } } as LoadedScript]
      const { input } = await begin(only, counters([E1, [[C1, 1]]]))
      await input.submit(storeInputs().setField({ component: C1, field: COUNT, value: 8 }))
      expect(events).toEqual([])
    })

    it('runs no changed for a write of a handler', async () => {
      const { events, scripts } = watch()
      const { tick, counts } = await begin(scripts, counters([E1, [[C1, 1]]]))
      await tick()
      expect(counts()).toEqual([2])
      expect(events).toEqual([])
    })
  })

  describe('writes', () => {
    it('names the script of each write and the ID of the component', async () => {
      const { tick, update } = await begin([
        counterScript(addOneHandler, 'Count'),
        otherScript({ 'time/advance': () => ({ count: 7 }) }, 'Seven'),
      ])
      await tick()
      expect(update().writes).toEqual([
        { type: 'set-field', payload: { component: C1, field: COUNT, value: 1 }, script: 'Count' },
        { type: 'set-field', payload: { component: C2, field: COUNT, value: 1 }, script: 'Count' },
        { type: 'set-field', payload: { component: C3, field: COUNT, value: 7 }, script: 'Seven' },
      ])
    })

    it('turns undefined into clear-field', async () => {
      const { tick, update, part } = await begin([counterScript({ 'time/advance': () => ({ count: undefined }) })])
      await tick()
      expect(update().writes[0]).toEqual({
        type: 'clear-field',
        payload: { component: C1, field: COUNT },
        script: 'Counter',
      })
      expect(part().entities[0]?.components[0]?.fields[COUNT]).toBeUndefined()
    })

    it('applies the writes of a tick one time', async () => {
      const { tick, input, update, counts } = await begin([counterScript(addOneHandler)])
      await tick()
      expect(counts()).toEqual([1, 1, 100])
      expect(update().writes).toHaveLength(2)
      await input.submit(storeInputs().setField({ component: C3, field: COUNT, value: 5 }))
      expect(counts()).toEqual([1, 1, 5])
      expect(update().writes).toEqual([])
    })

    it('clears the writes at time/set-running, and the store does not apply them again', async () => {
      const { tick, input, update, counts } = await begin([counterScript(addOneHandler)])
      await tick()
      await input.submit(timeInputs.setRunning(false))
      expect(update().writes).toEqual([])
      expect(counts()).toEqual([1, 1, 100])
    })
  })

  describe('the handler', () => {
    it('gets frozen props, a frozen context, self, and the lookups', async () => {
      const seen: Record<string, unknown> = {}
      const { tick } = await begin([
        counterScript({
          'time/advance': (props, context) => {
            if (context.self.component !== C2) {
              return undefined
            }
            seen.props = Object.isFrozen(props)
            seen.context = Object.isFrozen(context)
            seen.event = Object.isFrozen(context.event)
            seen.keys = Object.keys(props)
            seen.self = context.self
            seen.entity = context.entity(E1)?.components.map((c) => c.id)
            seen.components = context.components(E2, COUNTER).map((c) => c.id)
            seen.with = context.entitiesWith(OTHER).map((e) => e.id)
            seen.value = typeof context.random()
            return undefined
          },
        }),
      ])
      await tick()
      expect(seen).toEqual({
        props: true,
        context: true,
        event: true,
        keys: ['count', 'ticks', 'now', 'ms'],
        self: { component: C2, entity: E2, componentType: COUNTER },
        entity: [C1],
        components: [C2],
        with: [E3],
        value: 'number',
      })
    })

    it('accepts the input and records a fault when a handler throws', async () => {
      const { tick, part, update } = await begin([
        counterScript({
          'time/advance': () => {
            throw new Error('boom')
          },
        }),
      ])
      const before = part()
      const result = await tick()
      expect(result.ok).toBe(true)
      expect(part()).toBe(before)
      expect(update().fault?.message).toBe('boom')
    })

    it('records a fault when a handler writes a value of the wrong type', async () => {
      const { tick, update } = await begin([
        counterScript({ 'time/advance': () => ({ count: 'x' as unknown as number }) }),
      ])
      const result = await tick()
      expect(result.ok).toBe(true)
      expect(update().fault?.message).toContain('number')
    })
  })
})

describe('createUpdate: an asset', () => {
  const A1 = 'a_11111111-1111-4111-8111-111111111111'
  const CA = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

  const withAsset = (entities: Model['entities']): Model => ({
    ...model(),
    entities,
    assets: [entityOf(A1, [component(CA, COUNTER, { [COUNT]: 5, [TICKS]: 0, [NOW]: 0, [MS]: 0 })])],
  })

  const run = async (start: Model) => {
    const store = createStore({ model: start })
    const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store, scripts: [addOneScript] })] })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'update/start' })
    const before = hub.read().store as Model
    const result = await input.submit(timeInputs.advance(50))
    return { before, after: hub.read().store as Model, result }
  }

  it('runs the handler for the entity and not for the asset', async () => {
    const { after } = await run(withAsset([model().entities[0]]))
    expect(fieldsOf(after.entities[0], COUNTER)?.[COUNT]).toBe(1)
    expect(fieldsOf(after.assets[0], COUNTER)?.[COUNT]).toBe(5)
  })

  it('keeps the part when only an asset has the component type', async () => {
    const { before, after, result } = await run(withAsset([]))
    expect(result).toMatchObject({ ok: true })
    expect(after.assets).toBe(before.assets)
    expect(after.entities).toBe(before.entities)
    expect(fieldsOf(after.assets[0], COUNTER)?.[COUNT]).toBe(5)
  })
})

describe('createUpdate: a component field', () => {
  const LINK = 'ct_33333333-3333-4333-8333-333333333333'
  const TARGET = 'fld_55555555-5555-4555-8555-555555555555'
  const TARGET_ID = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'

  it('gives the handler the ID of the component as a string', async () => {
    const start: Model = {
      assets: [],
      definitions: [{ id: LINK, label: 'Link', fields: [{ id: TARGET, label: 'target', type: 'component' }] }],
      entities: [entityOf(E1, [{ id: C1, type: LINK, enabled: true, fields: { [TARGET]: TARGET_ID } } as never])],
    }
    const seen: unknown[] = []
    const script: LoadedScript = {
      name: 'Link',
      code: '',
      componentType: LINK,
      props: { target: TARGET },
      handlers: {
        'time/advance': (props) => {
          seen.push(props.target)
          return undefined
        },
      },
    }
    const store = createStore({ model: start })
    const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store, scripts: [script] })] })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(seen).toEqual([TARGET_ID])
  })
})

describe('createUpdate: update/send and update/resume with a held fault', () => {
  const faulty: LoadedScript = {
    name: 'Counter',
    code: '',
    componentType: COUNTER,
    props: { count: COUNT },
    handlers: {
      'reset-count': () => ({ count: 0 }),
      boom: () => {
        throw new Error('boom')
      },
    },
  }

  it('clears the fault with update/resume, and refuses update/send while the fault is held', async () => {
    const { hub, input } = setup([faulty], { time: false })
    await input.submit({ type: 'update/start' })
    await input.submit({ type: 'update/send', payload: { component: C1, name: 'boom' } })
    expect((hub.read()[UPDATE_ID] as UpdatePart).fault).not.toBeNull()
    const refused = await input.submit({ type: 'update/send', payload: { component: C1, name: 'reset-count' } })
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
    expect(JSON.stringify(refused.ok ? [] : refused.problems)).toContain(
      'A fault of the script Counter holds the construct.',
    )
    expect((await input.submit({ type: 'update/resume' })).ok).toBe(true)
    expect((hub.read()[UPDATE_ID] as UpdatePart).fault).toBeNull()
    expect((hub.read()[UPDATE_ID] as UpdatePart).missed).toBeNull()
  })

  it('keeps the fault for time/set-running with no running: true', () => {
    const [update] = createUpdate({ store: createStore({ model: model() }), scripts: [faulty] })
    const fault = { script: 'Counter', event: 'boom', entity: E1, component: C1, message: 'boom', seq: 1 }
    const held: UpdatePart = { ...update.initial, begun: true, fault }
    const input = { seq: 8, source: 'src', type: 'time/set-running', payload: {} }
    expect(update.apply(held, input, timeContext)).toBe(held)
  })

  it('sends no disable at the resume for a component that was disabled before a fault of update/send', async () => {
    const calls: string[] = []
    const watching: LoadedScript = {
      ...faulty,
      handlers: { ...faulty.handlers, disable: (_props, { self }) => void calls.push(self.component) },
    }
    const { input } = setup([watching], { time: false })
    await input.submit({ type: 'update/start' })
    await input.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    calls.length = 0
    await input.submit({ type: 'update/send', payload: { component: C1, name: 'boom' } })
    await input.submit({ type: 'update/resume' })
    expect(calls).toEqual([])
  })
})

describe('the exports of the package', () => {
  it('has the names of the public surface', async () => {
    const api = await import('./index.js')
    expect(Object.keys(api).sort()).toEqual([
      'ReferenceWriteError',
      'SECRET_MISSING',
      'TASKS_ID',
      'TASKS_INTERRUPT',
      'TASKS_PROGRESS',
      'TASKS_RESTORE',
      'TASKS_RESULT',
      'TASKS_STOP',
      'TASK_ENDED',
      'TASK_STOPPED',
      'TASK_STORAGE_ID',
      'TaskCycleError',
      'UPDATE_ID',
      'UPDATE_RELOAD',
      'UPDATE_RELOAD_FAILED',
      'UPDATE_RESUME',
      'UPDATE_SEND',
      'UPDATE_START',
      'attachScripts',
      'attachTaskRunner',
      'createImageCache',
      'createRestartLibrary',
      'createScriptLibrary',
      'createTasks',
      'createUpdate',
      'createUpdateSubsystem',
      'createVersionLibrary',
      'createWritesStore',
      'propsHash',
      'runTask',
      'scriptWrites',
      'waitingScripts',
    ])
  })
})
