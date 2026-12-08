import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type SubmitResult } from '@thrashplay/wishem-hub'
import { checkScripts, type Handler, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

const WIDGET = 'ct_11111111-1111-4111-8111-111111111111'
const PLAIN = 'ct_22222222-2222-4222-8222-222222222222'
const TITLE = 'fld_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const E2 = 'e_22222222-2222-4222-8222-222222222222'
const A1 = 'a_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C3 = 'c_33333333-3333-4333-8333-333333333333'
const C4 = 'c_44444444-4444-4444-8444-444444444444'
const C5 = 'c_55555555-5555-4555-8555-555555555555'

const widget = (id: string, title: string, enabled = true) => ({
  id,
  type: WIDGET,
  enabled,
  fields: { [TITLE]: title, [COUNT]: 0 },
})

const model = (patch: Partial<Model> = {}): Model => ({
  assets: [],
  definitions: [
    {
      id: WIDGET,
      label: 'Widget',
      fields: [
        { id: TITLE, label: 'title', type: 'string' },
        { id: COUNT, label: 'count', type: 'number' },
      ],
    },
    { id: PLAIN, label: 'Plain', fields: [] },
  ],
  entities: [
    { id: E1, enabled: true, components: [widget(C1, 'A'), widget(C2, 'B')] },
    { id: E2, enabled: true, components: [{ id: C3, type: PLAIN, enabled: true, fields: {} }] },
  ],
  ...patch,
})

type Handlers = Record<string, Handler<Record<string, PropValue>>>

const scriptsOf = (handlers: Handlers) =>
  checkScripts([
    {
      name: 'AppBar',
      sidecar: { componentType: WIDGET, props: { title: TITLE, count: COUNT } },
      code: { default: handlers },
    },
  ])

const open = (handlers: Handlers, start: Model = model(), begin = true) => {
  const store = createStore({ model: start })
  const hub = createHub({
    subsystems: [...createUpdate({ store, scripts: scriptsOf(handlers) })],
    checkpointInterval: 1000,
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const send = (component: string, name: string) => input.submit({ type: UPDATE_SEND, payload: { component, name } })
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const fieldOf = (component: string, field: string) =>
    (hub.read().store as Model).entities.flatMap((entity) => entity.components).find((c) => c.id === component)?.fields[
      field
    ]
  const titles = () =>
    (hub.read().store as Model).entities.flatMap((entity) =>
      entity.components.filter((c) => c.type === WIDGET).map((c) => c.fields[TITLE]),
    )
  const ready = begin ? input.submit({ type: UPDATE_START }) : Promise.resolve(undefined)
  return { hub, input, send, part, titles, fieldOf, ready }
}

const problem = (result: SubmitResult) => {
  expect(result.ok).toBe(false)
  if (result.ok) {
    return ''
  }
  expect(result.reason).toBe('invalid')
  return result.problems.map((p) => p.message).join('; ')
}

const reset: Handlers = { 'reset-title': () => ({ title: 'Wishem' }) }

describe('update/send: a handler of a custom name', () => {
  it('runs the handler and writes the changed props', async () => {
    const o = open(reset)
    await o.ready
    expect((await o.send(C1, 'reset-title')).ok).toBe(true)
    expect(o.titles()).toEqual(['Wishem', 'B'])
    expect(o.part().writes).toEqual([
      { type: 'set-field', payload: { component: C1, field: TITLE, value: 'Wishem' }, script: 'AppBar' },
    ])
  })

  it('runs the handler one time for the named component only', async () => {
    const calls: string[] = []
    const o = open({
      'reset-title': (_props, context) => {
        calls.push(context.self.component)
        return { title: 'Wishem' }
      },
    })
    await o.ready
    await o.send(C2, 'reset-title')
    expect(calls).toEqual([C2])
    expect(o.titles()).toEqual(['A', 'Wishem'])
  })

  it('gives the event with the custom name', async () => {
    const events: unknown[] = []
    const o = open({
      generate: (_props, context) => {
        events.push(context.event)
        return undefined
      },
    })
    await o.ready
    await o.send(C1, 'generate')
    expect(events).toEqual([{ type: 'generate', values: {} }])
  })

  it('sends no changed event for its writes', async () => {
    const changed: string[] = []
    const o = open({
      ...reset,
      changed: (_props, context) => {
        changed.push(context.self.component)
        return undefined
      },
    })
    await o.ready
    await o.send(C1, 'reset-title')
    expect(changed).toEqual([])
  })

  it('records the input and runs the handler again in a replay with the same random values', async () => {
    const handlers: Handlers = {
      roll: (_props, context) => ({ count: Math.floor(context.random() * 1_000_000) + 1 }),
    }
    const first = open(handlers)
    await first.ready
    await first.send(C1, 'roll')
    await first.send(C2, 'roll')
    const record = first.hub.record()
    expect(record.map((i) => i.type)).toEqual([UPDATE_START, UPDATE_SEND, UPDATE_SEND])
    expect(record[1]).toMatchObject({ source: 'input', payload: { component: C1, name: 'roll' } })
    expect(first.fieldOf(C1, COUNT)).not.toBe(0)
    const second = open(handlers, model(), false)
    for (const recorded of record) {
      await second.input.submit({ type: recorded.type, payload: recorded.payload })
    }
    expect(second.hub.read()).toEqual(first.hub.read())
  })

  it('restores the count of the first input after a rewind', async () => {
    const handlers: Handlers = {
      roll: (_props, context) => ({ count: Math.floor(context.random() * 1_000_000) + 1 }),
    }
    const o = open(handlers)
    await o.ready
    // seq 1 is update/start, and 2 to 4 are the sends.
    await o.send(C1, 'roll')
    const first = o.fieldOf(C1, COUNT)
    await o.send(C1, 'roll')
    await o.send(C1, 'roll')
    const last = o.fieldOf(C1, COUNT)
    expect(first).not.toBe(last)
    await o.input.submit(hubInputs.rewind(2))
    expect(o.fieldOf(C1, COUNT)).toBe(first)
    expect(o.fieldOf(C1, COUNT)).not.toBe(last)
  })
})

describe('update/send: a refusal', () => {
  it('refuses a payload that is not correct', async () => {
    const o = open(reset)
    await o.ready
    const bad = await o.input.submit({ type: UPDATE_SEND, payload: { component: 5, name: 'x' } })
    expect(problem(bad)).toContain('component')
    const none = await o.input.submit({ type: UPDATE_SEND })
    expect(problem(none)).toContain('payload')
    expect(o.hub.record()).toHaveLength(1)
  })

  it('gives the path of the field in each refusal that names a field', async () => {
    const o = open(reset)
    await o.ready
    const problemsOf = async (component: string, name: string) => {
      const result = await o.send(component, name)
      return result.ok ? [] : result.problems
    }
    expect(await problemsOf(C5, 'reset-title')).toMatchObject([{ path: ['payload', 'component'] }])
    expect(await problemsOf(C3, 'reset-title')).toMatchObject([{ path: ['payload', 'component'] }])
    expect(await problemsOf(C1, 'generate')).toMatchObject([{ path: ['payload', 'name'] }])
    expect(await problemsOf(C1, 'start')).toMatchObject([{ path: ['payload', 'name'] }])
  })

  it('gives no path when the scripts did not start', async () => {
    const o = open(reset, model(), false)
    const result = await o.send(C1, 'reset-title')
    expect(result.ok ? [] : result.problems).toEqual([{ message: 'The scripts did not start.' }])
  })

  it('refuses a name that is an event', async () => {
    const o = open(reset)
    await o.ready
    expect(problem(await o.send(C1, 'start'))).toBe('The name "start" is not a custom name.')
    expect(o.hub.record()).toHaveLength(1)
  })

  it('refuses a name that only the object prototype has', async () => {
    const o = open(reset)
    await o.ready
    expect(problem(await o.send(C1, 'constructor'))).toBe('The script AppBar has no handler "constructor".')
  })

  it('refuses a component that is not in the model', async () => {
    const o = open(reset)
    await o.ready
    expect(problem(await o.send(C5, 'reset-title'))).toContain(C5)
  })

  it('refuses a component of an asset', async () => {
    let ran = false
    const o = open(
      {
        'reset-title': () => {
          ran = true
          return undefined
        },
      },
      model({ assets: [{ id: A1, enabled: true, components: [widget(C4, 'Asset')] }] }),
    )
    await o.ready
    expect(problem(await o.send(C4, 'reset-title'))).toContain(C4)
    expect(ran).toBe(false)
  })

  it('refuses a disabled component', async () => {
    const start = model()
    const o = open(reset, {
      ...start,
      entities: [
        { id: E1, enabled: true, components: [widget(C1, 'A', false), widget(C2, 'B')] },
        ...start.entities.slice(1),
      ],
    })
    await o.ready
    expect(problem(await o.send(C1, 'reset-title'))).toBe(`The component ${C1} is disabled.`)
  })

  it('refuses a component of a disabled entity and leaves the part as it was', async () => {
    const start = model()
    const first = start.entities[0]
    const o = open(reset, { ...start, entities: [{ ...first, enabled: false }, ...start.entities.slice(1)] })
    await o.ready
    const before = o.part()
    expect(problem(await o.send(C1, 'reset-title'))).toContain('disabled')
    expect(o.part()).toBe(before)
  })

  it('refuses a component type with no script', async () => {
    const o = open(reset)
    await o.ready
    expect(problem(await o.send(C3, 'reset-title'))).toBe(`The component type ${PLAIN} has no script.`)
  })

  it('refuses a name that the script has no handler for', async () => {
    const o = open(reset)
    await o.ready
    expect(problem(await o.send(C1, 'generate'))).toBe('The script AppBar has no handler "generate".')
  })

  it('refuses before update/start', async () => {
    const o = open(reset, model(), false)
    expect(problem(await o.send(C1, 'reset-title'))).toBe('The scripts did not start.')
    expect(o.hub.record()).toHaveLength(0)
  })

  it('refuses while a fault is held', async () => {
    const o = open({
      ...reset,
      explode: () => {
        throw new Error('boom')
      },
    })
    await o.ready
    expect((await o.send(C1, 'explode')).ok).toBe(true)
    expect(o.part().fault).toMatchObject({ script: 'AppBar', event: 'explode', message: 'boom' })
    const before = o.hub.record().length
    expect(problem(await o.send(C1, 'reset-title'))).toBe('A fault of the script AppBar holds the construct.')
    expect(o.hub.record()).toHaveLength(before)
  })
})

describe('update/send with the store inputs', () => {
  it('lets a handler write after an input of the store', async () => {
    const o = open(reset)
    await o.ready
    await o.input.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'Studio' }))
    expect(o.titles()).toEqual(['Studio', 'B'])
    await o.send(C1, 'reset-title')
    expect(o.titles()).toEqual(['Wishem', 'B'])
  })
})
