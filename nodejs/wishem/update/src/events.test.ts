import type { Model, PropMap } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { changedProps, eventsOf, liveComponents, retypedComponents, type EventRuleInput } from './events.js'

const TYPE = 'ct_11111111-1111-4111-8111-111111111111'
const PLAIN = 'ct_22222222-2222-4222-8222-222222222222'
const F1 = 'fld_11111111-1111-4111-8111-111111111111'
const F2 = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const E2 = 'e_22222222-2222-4222-8222-222222222222'
const A = 'c_aaaaaaaa-1111-4111-8111-111111111111'
const B = 'c_bbbbbbbb-1111-4111-8111-111111111111'
const C = 'c_cccccccc-1111-4111-8111-111111111111'

const MAP: PropMap = { first: F1, second: F2 }
const propMapOf = (type: string): PropMap | undefined => (type === TYPE ? MAP : undefined)

interface Layout {
  entity: string
  components: { id: string; type?: string; fields?: Record<string, string> }[]
}

const model = (layout: Layout[]): Model => ({
  assets: [],
  definitions: [],
  entities: layout.map(({ entity, components }) => ({
    id: entity,
    enabled: true,
    components: components.map(({ id, type, fields }) => ({
      id,
      type: type ?? TYPE,
      enabled: true,
      fields: fields ?? {},
    })),
  })),
})

const plain: Model = model([
  { entity: E1, components: [{ id: A }, { id: B }] },
  { entity: E2, components: [{ id: C, type: PLAIN }] },
])

const disable = (source: Model, entity: string, component?: string): Model => ({
  ...source,
  entities: source.entities.map((item) => {
    if (item.id !== entity) {
      return item
    }
    if (component === undefined) {
      return { ...item, enabled: false }
    }
    return { ...item, components: item.components.map((c) => (c.id === component ? { ...c, enabled: false } : c)) }
  }),
})

const input = (overrides: Partial<EventRuleInput> & Pick<EventRuleInput, 'model'>): EventRuleInput => ({
  begun: true,
  started: [],
  live: new Set(),
  changed: {},
  tick: false,
  ...overrides,
})

const names = (result: ReturnType<typeof eventsOf>) => result.events.map((e) => `${e.event}:${e.component}`)

describe('liveComponents', () => {
  it('holds the enabled components of the enabled entities', () => {
    const source = disable(disable(plain, E1, B), E2)
    expect([...liveComponents(source)]).toEqual([A])
  })
})

describe('eventsOf', () => {
  it('gives start to each live component that did not start, in the model order, also for a type with no script', () => {
    const result = eventsOf(input({ model: plain }))
    expect(names(result)).toEqual([`start:${A}`, `start:${B}`, `start:${C}`])
    expect(result.started).toEqual([A, B, C])
    expect(result.events[2]).toMatchObject({ entity: E2, componentType: PLAIN })
  })

  it('gives no event and keeps started before the start', () => {
    const result = eventsOf(input({ model: plain, begun: false, tick: true }))
    expect(result).toEqual({ events: [], started: [] })
  })

  it('gives no start to a component that is not live, and does not add it to started', () => {
    const result = eventsOf(input({ model: disable(plain, E1, B) }))
    expect(names(result)).toEqual([`start:${A}`, `start:${C}`])
    expect(result.started).toEqual([A, C])
  })

  it('gives enable to a started component that was not live and is live now', () => {
    const result = eventsOf(input({ model: plain, started: [A, B, C], live: new Set([A, C]) }))
    expect(names(result)).toEqual([`enable:${B}`])
  })

  it('gives disable to a started component that was live and is not live now, and keeps it in started', () => {
    const result = eventsOf(input({ model: disable(plain, E1), started: [A, B, C], live: new Set([A, B, C]) }))
    expect(names(result)).toEqual([`disable:${A}`, `disable:${B}`])
    expect(result.started).toEqual([A, B, C])
  })

  it('gives reload to each started live component whose type is in reloaded, in the model order', () => {
    const result = eventsOf(
      input({ model: plain, started: [A, B, C], live: new Set([A, B, C]), reloaded: new Set([TYPE]) }),
    )
    expect(names(result)).toEqual([`reload:${A}`, `reload:${B}`])
  })

  it('gives reload and then changed to one component whose type reloaded and whose prop changed', () => {
    const result = eventsOf(
      input({
        model: plain,
        started: [A, B, C],
        live: new Set([A, B, C]),
        reloaded: new Set([TYPE]),
        changed: { [A]: ['first'] },
      }),
    )
    expect(names(result)).toEqual([`reload:${A}`, `changed:${A}`, `reload:${B}`])
  })

  it('gives no reload to a disabled component, and gives disable in its place', () => {
    const result = eventsOf(
      input({ model: disable(plain, E1, B), started: [A, B, C], live: new Set([A, B, C]), reloaded: new Set([TYPE]) }),
    )
    expect(names(result)).toEqual([`reload:${A}`, `disable:${B}`])
  })

  it('gives no event to a component that was not live and is not live now', () => {
    const result = eventsOf(input({ model: disable(plain, E1, B), started: [A, B, C], live: new Set([A, C]) }))
    expect(result.events).toEqual([])
  })

  it('gives time/advance to each started live component, in the model order', () => {
    const result = eventsOf(input({ model: plain, started: [A, B, C], live: new Set([A, B, C]), tick: true }))
    expect(names(result)).toEqual([`time/advance:${A}`, `time/advance:${B}`, `time/advance:${C}`])
  })

  it('gives no event for a component of an asset', () => {
    const withAsset: Model = {
      ...plain,
      assets: [
        {
          id: 'a_11111111-1111-4111-8111-111111111111',
          enabled: true,
          components: plain.entities[0]?.components ?? [],
        },
      ],
    }
    const first = eventsOf(input({ model: withAsset }))
    const tick = eventsOf(input({ model: withAsset, started: [A, B, C], live: new Set([A, B, C]), tick: true }))

    expect(names(first)).toEqual([`start:${A}`, `start:${B}`, `start:${C}`])
    expect(names(tick)).toEqual([`time/advance:${A}`, `time/advance:${B}`, `time/advance:${C}`])
    expect(liveComponents(withAsset)).toEqual(new Set([A, B, C]))
  })

  it('gives changed with the names of the changed props', () => {
    const result = eventsOf(
      input({
        model: plain,
        started: [A, B, C],
        live: new Set([A, B, C]),
        changed: { [B]: ['first', 'second'], [A]: [] },
      }),
    )
    expect(result.events).toEqual([
      { event: 'changed', entity: E1, component: B, componentType: TYPE, props: ['first', 'second'] },
    ])
  })

  it('gives start in place of changed to a component that did not start', () => {
    const result = eventsOf(
      input({ model: plain, started: [A, C], live: new Set([A, B, C]), changed: { [B]: ['first'] } }),
    )
    expect(names(result)).toEqual([`start:${B}`])
  })

  it('gives each component at most one event: enable wins over changed', () => {
    const result = eventsOf(
      input({ model: plain, started: [A, B, C], live: new Set([A, C]), changed: { [B]: ['first'] } }),
    )
    expect(names(result)).toEqual([`enable:${B}`])
  })

  it('drops a component that left the model from started and gives it no event', () => {
    const result = eventsOf(input({ model: plain, started: [A, 'c_gone', B, C], live: new Set([A, 'c_gone', B, C]) }))
    expect(result.events).toEqual([])
    expect(result.started).toEqual([A, B, C])
  })

  it('gives start again to a component that left and came back', () => {
    const left = eventsOf(input({ model: model([{ entity: E1, components: [{ id: A }] }]), started: [A, B] }))
    expect(left.started).toEqual([A])
    const back = eventsOf(input({ model: plain, started: left.started, live: new Set([A]) }))
    expect(names(back)).toEqual([`start:${B}`, `start:${C}`])
  })

  it('keeps a started component that moved to a new entity, with changed and no start', () => {
    const moved = model([
      { entity: E2, components: [{ id: A, fields: { [F1]: 'x' } }] },
      { entity: E1, components: [{ id: B }] },
    ])
    const before = model([{ entity: E1, components: [{ id: A, fields: { [F1]: 'y' } }, { id: B }] }])
    const result = eventsOf(
      input({
        model: moved,
        started: [A, B],
        live: liveComponents(before),
        changed: changedProps(before, moved, propMapOf),
      }),
    )
    expect(result.events).toEqual([
      { event: 'changed', entity: E2, component: A, componentType: TYPE, props: ['first'] },
    ])
    expect(result.started).toEqual([A, B])
  })
})

describe('a component that keeps its ID and gets a different type', () => {
  const retyped = model([
    { entity: E1, components: [{ id: A, type: PLAIN }, { id: B }] },
    { entity: E2, components: [{ id: C, type: PLAIN }] },
  ])

  it('names the retyped components', () => {
    expect([...retypedComponents(plain, retyped)]).toEqual([A])
  })

  it('gives start to the new type, and no event to the old type', () => {
    const result = eventsOf(
      input({ model: retyped, started: [A, B, C], live: new Set([A, B, C]), retyped: new Set([A]) }),
    )
    expect(names(result)).toEqual([`start:${A}`])
    expect(result.events[0]).toMatchObject({ componentType: PLAIN })
    expect(result.started).toEqual([A, B, C])
  })

  it('gives start in place of changed and time/advance', () => {
    const result = eventsOf(
      input({
        model: retyped,
        started: [A, B, C],
        live: new Set([A, B, C]),
        retyped: new Set([A]),
        changed: { [A]: ['first'] },
        tick: true,
      }),
    )
    expect(names(result)).toEqual([`start:${A}`, `time/advance:${B}`, `time/advance:${C}`])
  })

  it('gives no start to a retyped component that is not live', () => {
    const result = eventsOf(
      input({ model: disable(retyped, E1, A), started: [A, B, C], live: new Set([A, B, C]), retyped: new Set([A]) }),
    )
    expect(result.events).toEqual([])
    expect(result.started).toEqual([B, C])
  })
})

describe('changedProps', () => {
  const before = model([
    {
      entity: E1,
      components: [
        { id: A, fields: { [F1]: 'a', [F2]: 'b' } },
        { id: C, type: PLAIN, fields: { [F1]: 'a' } },
      ],
    },
  ])

  it('names the changed props in the order of the map', () => {
    const after = model([
      {
        entity: E1,
        components: [
          { id: A, fields: { [F2]: 'y', [F1]: 'z' } },
          { id: C, type: PLAIN, fields: { [F1]: 'z' } },
        ],
      },
    ])
    expect(changedProps(before, after, propMapOf)).toEqual({ [A]: ['first', 'second'] })
  })

  it('names a prop whose value was removed', () => {
    const after = model([
      {
        entity: E1,
        components: [
          { id: A, fields: { [F1]: 'a' } },
          { id: C, type: PLAIN },
        ],
      },
    ])
    expect(changedProps(before, after, propMapOf)).toEqual({ [A]: ['second'] })
  })

  it('gives nothing for the same values, for a new component, and for an unmapped field', () => {
    const after = model([
      { entity: E1, components: [{ id: A, fields: { [F1]: 'a', [F2]: 'b', other: 'q' } }, { id: B }] },
    ])
    expect(changedProps(before, after, propMapOf)).toEqual({})
  })
})
