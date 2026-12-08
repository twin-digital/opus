import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord, type SubmitResult } from '@thrashplay/wishem-hub'
import { checkScripts, type CustomEvent, type Script } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

const HERO = 'ct_11111111-1111-4111-8111-111111111111'
const MOVE_X = 'fld_11111111-1111-4111-8111-111111111111'
const MOVE_Y = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: HERO,
      label: 'Hero',
      fields: [
        { id: MOVE_X, label: 'moveX', type: 'number' },
        { id: MOVE_Y, label: 'moveY', type: 'number' },
      ],
    },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [{ id: C1, type: HERO, enabled: true, fields: { [MOVE_X]: 9, [MOVE_Y]: 9 } }],
    },
  ],
}

interface Props {
  readonly moveX: number | undefined
  readonly moveY: number | undefined
}

const open = (record?: HubRecord) => {
  const events: CustomEvent[] = []
  const script: Script<Props, 'move'> = {
    move: (_props, context) => {
      events.push(context.event)
      const { x, y } = context.event.values
      return typeof x === 'number' && typeof y === 'number' ? { moveX: x, moveY: y } : undefined
    },
  }
  const scripts = checkScripts([
    {
      name: 'Hero',
      sidecar: { componentType: HERO, props: { moveX: MOVE_X, moveY: MOVE_Y } },
      code: { default: script },
    },
  ])
  const hub = createHub({
    subsystems: [...createUpdate({ store: createStore({ model }), scripts })],
    checkpointInterval: 1000,
    ...(record === undefined ? {} : { record }),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const move = (values?: unknown) =>
    input.submit({
      type: UPDATE_SEND,
      payload: { component: C1, name: 'move', ...(values === undefined ? {} : { values }) },
    })
  const fields = () => {
    const component = (hub.read().store as Model).entities[0].components[0]
    return [component.fields[MOVE_X], component.fields[MOVE_Y]]
  }
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const start = () => input.submit({ type: UPDATE_START })
  return { hub, input, move, fields, part, start, events }
}

const problemsOf = (result: SubmitResult) => {
  expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  return result.ok ? [] : result.problems
}

describe('update/send gives the values to the handler', () => {
  it('sets the fields from the values', async () => {
    const o = open()
    await o.start()
    expect((await o.move({ x: 1, y: 0 })).ok).toBe(true)
    expect(o.fields()).toEqual([1, 0])
    expect(o.part().writes).toMatchObject([
      { script: 'Hero', payload: { field: MOVE_X, value: 1 } },
      { script: 'Hero', payload: { field: MOVE_Y, value: 0 } },
    ])
  })

  it('gives the same fields after each input in a replay', async () => {
    const first = open()
    await first.start()
    const sent = [
      { x: 1, y: 0 },
      { x: 0, y: -1 },
      { x: 0.5, y: 0.5 },
    ]
    const noted: unknown[] = []
    for (const values of sent) {
      await first.move(values)
      noted.push(first.fields())
    }
    expect(noted).toEqual([
      [1, 0],
      [0, -1],
      [0.5, 0.5],
    ])
    const record = first.hub.record()
    expect(record.slice(1).map((input) => input.payload)).toEqual(
      sent.map((values) => ({ component: C1, name: 'move', values })),
    )
    const replay = open({ start: first.hub.recordStart(), inputs: record })
    expect(replay.fields()).toEqual(noted[2])
    for (const [index, input] of record.slice(1).entries()) {
      await replay.input.submit(hubInputs.rewind(input.seq))
      expect(replay.fields()).toEqual(noted[index])
    }
  })

  it('gives an empty object for an input with no values', async () => {
    const o = open()
    await o.start()
    expect((await o.move()).ok).toBe(true)
    expect(o.events).toEqual([{ type: 'move', values: {} }])
    expect(o.hub.record()[1]?.payload).toStrictEqual({ component: C1, name: 'move' })
  })

  it('values.toString is undefined', async () => {
    const o = open()
    await o.start()
    await o.move()
    await o.move({ x: 1, y: 0 })
    expect(o.events).toHaveLength(2)
    for (const event of o.events) {
      expect(event.values.toString).toBeUndefined()
      expect(Object.getPrototypeOf(event.values)).toBeNull()
      expect(Object.isFrozen(event.values)).toBe(true)
      expect(Object.isFrozen(event)).toBe(true)
    }
    expect(o.events[1]?.values).not.toBe((o.hub.record()[2]?.payload as { values: unknown }).values)
  })
})

describe('the update subsystem refuses values that are not correct', () => {
  const refused = async (values: unknown) => {
    const o = open()
    await o.start()
    const problems = problemsOf(await o.move(values))
    expect(o.events).toEqual([])
    expect(o.hub.record()).toHaveLength(1)
    return problems
  }

  it('refuses a value that is an object', async () => {
    expect(await refused({ position: { x: 1 } })).toEqual([
      {
        message: 'The value "position" of the event is not a number, a text, or a boolean.',
        path: ['payload', 'values', 'position'],
      },
    ])
  })

  it('refuses values that are a list', async () => {
    expect(await refused([1, 0])).toMatchObject([{ path: ['payload', 'values'] }])
  })

  it('refuses 17 values and names the limit of 16', async () => {
    const values = Object.fromEntries(Array.from({ length: 17 }, (_, n) => [`v${String(n)}`, n]))
    expect(await refused(values)).toMatchObject([{ message: 'The event has 17 values. The limit is 16.' }])
  })
})
