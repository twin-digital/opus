import type { Component, ComponentTypeDefinition, Model } from '@thrashplay/wishem-core'
import { createStore } from '@thrashplay/wishem-core'
import {
  createChannelPair,
  createHub,
  openLink,
  serveLink,
  type Channel,
  type Hub,
  type Input,
  LinkClosedError,
  type Port,
  type RemoteLink,
} from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import {
  createViewTools,
  RESERVED_PROP_NAMES,
  sendInput,
  stubViewTools,
  type InputPort,
  type ViewToolsCall,
} from './view-tools.js'

const CT = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const FLD_TITLE = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const FLD_DONE = 'fld_aaaaaaaa-0000-4000-8000-000000000012'
const FLD_DUP = 'fld_aaaaaaaa-0000-4000-8000-000000000013'
const E1 = 'e_aaaaaaaa-0000-4000-8000-000000000021'

const componentIds = new Map<string, string>()

/**
 * A stable component ID for one component type of one entity.
 */
const cid = (entity: string, type: string): string => {
  const key = `${entity}|${type}`
  const known = componentIds.get(key)
  if (known !== undefined) {
    return known
  }
  const id = `c_00000000-0000-4000-8000-${String(componentIds.size + 1).padStart(12, '0')}`
  componentIds.set(key, id)
  return id
}

const comp = (entity: string, type: string, fields: Component['fields'] = {}): Component => ({
  id: cid(entity, type),
  type,
  enabled: true,
  fields,
})

const definition: ComponentTypeDefinition = {
  id: CT,
  label: 'Task',
  fields: [
    { id: FLD_TITLE, label: 'Title', type: 'string' },
    { id: FLD_DONE, label: 'done', type: 'boolean' },
    { id: FLD_DUP, label: 'title', type: 'string' },
  ],
}

const model: Model = {
  assets: [],
  definitions: [definition],
  entities: [{ id: E1, enabled: true, components: [comp(E1, CT, { [FLD_TITLE]: 'One', [FLD_DONE]: false })] }],
}

const world = () => {
  const hub = createHub({
    subsystems: [
      createStore({ model }),
      { id: 'time', inputs: ['time/set-running'], initial: {}, apply: (part: object) => part },
      {
        id: 'boom',
        inputs: ['boom/go'],
        initial: {},
        apply: () => {
          throw new Error('It broke.')
        },
      },
    ],
  })
  hub.start()
  return { hub, input: hub.attach({ id: 'tester', kind: 'input' }) }
}

const remote = async (hub: Hub) => {
  const [client, server] = createChannelPair()
  const sent: string[] = []
  const tapped: Channel = {
    ...client,
    send: (text) => {
      sent.push(text)
      client.send(text)
    },
  }
  serveLink(hub, server)
  const link: RemoteLink = await openLink(tapped, [{ id: 'remote-input', kind: 'input' }])
  return { link, port: link.ports['remote-input'], sent, server }
}

const props = { title: FLD_TITLE, done: FLD_DONE, other: FLD_DUP, ghost: 'fld_aaaaaaaa-0000-4000-8000-0000000000ff' }

const toolsFor = (input?: InputPort) => createViewTools({ input, component: cid(E1, CT), definition, props })

const titleOf = (hub: Hub) => (hub.read().store as Model).entities[0]?.components[0]?.fields[FLD_TITLE]

describe('createViewTools with a direct port', () => {
  it('sends a set-field input with the IDs of the component and the field', async () => {
    const { hub, input } = world()
    const outcome = await toolsFor(input).setField('done', true)

    expect(outcome.ok).toBe(true)
    expect(hub.record()).toEqual([
      expect.objectContaining({
        source: 'tester',
        type: 'store/set-field',
        payload: { component: cid(E1, CT), field: FLD_DONE, value: true },
      }),
    ])
  })

  it('finds the field through the prop map, not through the label', async () => {
    const { hub, input } = world()
    await toolsFor(input).setField('other', 'Changed')

    expect(hub.record()).toEqual([
      expect.objectContaining({ payload: { component: cid(E1, CT), field: FLD_DUP, value: 'Changed' } }),
    ])
  })

  it('keeps working after a new label', async () => {
    const { hub, input } = world()
    const relabeled: ComponentTypeDefinition = {
      ...definition,
      fields: definition.fields.map((field) => ({ ...field, label: `New ${field.label}` })),
    }
    const tools = createViewTools({ input, component: cid(E1, CT), definition: relabeled, props })

    expect((await tools.setField('title', 'Changed')).ok).toBe(true)
    expect(titleOf(hub)).toBe('Changed')
  })

  it('gives invalid with a problem that names the name, and sends no input, for a name that the map does not have', async () => {
    const { hub, input } = world()
    const outcome = await toolsFor(input).setField('colour', 'red')

    expect(outcome).toMatchObject({ ok: false, reason: 'invalid' })
    expect(outcome.ok ? '' : outcome.problems.map((problem) => problem.message).join()).toContain('colour')
    expect(hub.record()).toEqual([])
  })

  it('gives invalid, and sends no input, for a name whose field the definition does not have', async () => {
    const { hub, input } = world()
    const outcome = await toolsFor(input).setField('ghost', 'x')

    expect(outcome).toMatchObject({ ok: false, reason: 'invalid' })
    expect(outcome.ok ? '' : outcome.problems.map((problem) => problem.message).join()).toContain('ghost')
    expect(hub.record()).toEqual([])
  })

  it('gives invalid for a label that has the form of a name when the map does not have it', async () => {
    const { hub, input } = world()

    expect(await toolsFor(input).setField('Title', 'x')).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.record()).toEqual([])
  })

  it('gives invalid for a reserved name in the map', async () => {
    const { hub, input } = world()
    const tools = createViewTools({
      input,
      component: cid(E1, CT),
      definition,
      props: { wishem: FLD_TITLE, key: FLD_DONE },
    })

    expect(await tools.setField('wishem', 'x')).toMatchObject({ ok: false, reason: 'invalid' })
    expect(await tools.setField('key', 'x')).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.record()).toEqual([])
  })

  it('gives invalid for an empty name, and sends no input', async () => {
    const { hub, input } = world()

    expect(await toolsFor(input).setField('' as 'title', 'x')).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.record()).toEqual([])
  })

  it('gives the outcome ok with the sequence number of the hub', async () => {
    const { input } = world()
    const tools = toolsFor(input)
    await tools.setField('title', 'a')
    expect(await tools.setField('title', 'b')).toEqual({ ok: true, seq: 2 })
  })

  it('gives the rejection of the hub as the outcome', async () => {
    const { input } = world()
    const outcome = await toolsFor(input).setField('done', 'yes')
    expect(outcome).toMatchObject({ ok: false, reason: 'invalid' })
    expect(outcome.ok ? [] : outcome.problems).not.toEqual([])
  })

  it('sends the input of submit as it is', async () => {
    const { hub, input } = world()
    const outcome = await toolsFor(input).submit({ type: 'time/set-running', payload: { running: false } })

    expect(outcome.ok).toBe(true)
    expect(hub.record()).toEqual([
      expect.objectContaining({ source: 'tester', type: 'time/set-running', payload: { running: false } }),
    ])
  })

  it('gives unknown-type for an input that no subsystem takes', async () => {
    const { input } = world()
    expect(await toolsFor(input).submit({ type: 'nothing/here' })).toMatchObject({ ok: false, reason: 'unknown-type' })
  })

  it('gives not-permitted and sends no input when there is no input port', async () => {
    const { hub } = world()
    const tools = toolsFor(undefined)

    expect(await tools.setField('title', 'x')).toEqual({ ok: false, reason: 'not-permitted', problems: [] })
    expect(await tools.submit({ type: 'time/set-running' })).toEqual({
      ok: false,
      reason: 'not-permitted',
      problems: [],
    })
    expect(hub.record()).toEqual([])
  })

  it('gives failed when the port rejects with an error', async () => {
    const port: InputPort = { submit: () => Promise.reject(new Error('boom')) }
    expect(await toolsFor(port).setField('title', 'x')).toEqual({ ok: false, reason: 'failed', problems: [] })
  })

  it('gives failed when the port throws', async () => {
    const port: InputPort = {
      submit: () => {
        throw new Error('boom')
      },
    }
    expect(await toolsFor(port).submit({ type: 'a/b' })).toEqual({ ok: false, reason: 'failed', problems: [] })
  })
})

describe('send', () => {
  it('sends update/send with the ID of the component and the name, and records it', async () => {
    const hub = createHub({
      subsystems: [{ id: 'update', inputs: ['update/send'], initial: {}, apply: (part: object) => part }],
    })
    hub.start()
    const input = hub.attach({ id: 'tester', kind: 'input' })
    const outcome = await toolsFor(input).send('reset-title')
    expect(outcome.ok).toBe(true)
    expect(hub.record()).toEqual([
      expect.objectContaining({
        source: 'tester',
        type: 'update/send',
        payload: { component: cid(E1, CT), name: 'reset-title' },
      }),
    ])
  })

  it('gives invalid with a problem that names the name for an event name, and sends no input', async () => {
    const calls: unknown[] = []
    const port: InputPort = {
      submit: (message) => {
        calls.push(message)
        return Promise.resolve({ ok: true, seq: 1 })
      },
    }
    const outcome = await toolsFor(port).send('start')
    expect(outcome).toMatchObject({ ok: false, reason: 'invalid' })
    expect(JSON.stringify(outcome)).toContain('start')
    expect(calls).toEqual([])
  })

  it('gives invalid for a name of a wrong form, and sends no input', async () => {
    const calls: unknown[] = []
    const port: InputPort = {
      submit: (message) => {
        calls.push(message)
        return Promise.resolve({ ok: true, seq: 1 })
      },
    }
    expect(await toolsFor(port).send('Reset_Title')).toMatchObject({ ok: false, reason: 'invalid' })
    expect(calls).toEqual([])
  })

  it('sends the ID of the component of the view, also for two components of one type', async () => {
    const calls: Input[] = []
    const port: InputPort = {
      submit: (message) => {
        calls.push(message)
        return Promise.resolve({ ok: true, seq: 1 })
      },
    }
    const second = 'c_00000000-0000-4000-8000-0000000000aa'
    await toolsFor(port).send('reset-title')
    await createViewTools({ input: port, component: second, definition, props }).send('generate')
    expect(calls).toEqual([
      { type: 'update/send', payload: { component: cid(E1, CT), name: 'reset-title' } },
      { type: 'update/send', payload: { component: second, name: 'generate' } },
    ])
  })

  const sendHub = () => {
    const hub = createHub({
      subsystems: [{ id: 'update', inputs: ['update/send'], initial: {}, apply: (part: object) => part }],
    })
    hub.start()
    return { hub, input: hub.attach({ id: 'tester', kind: 'input' }) }
  }

  it('sends the values of a direction in the payload', async () => {
    const { hub, input } = sendHub()

    expect((await toolsFor(input).send('move', { x: 1, y: 0 })).ok).toBe(true)
    expect(hub.record()).toEqual([
      expect.objectContaining({
        type: 'update/send',
        payload: { component: cid(E1, CT), name: 'move', values: { x: 1, y: 0 } },
      }),
    ])
  })

  it('gives invalid with the problem of the check for a value that is an object, and sends no input', async () => {
    const { hub, input } = sendHub()
    const outcome = await toolsFor(input).send('move', { position: { x: 1 } } as never)

    expect(outcome).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [
        {
          message: 'The value "position" of the event is not a number, a text, or a boolean.',
          path: ['values', 'position'],
        },
      ],
    })
    expect(hub.record()).toEqual([])
  })

  it('gives invalid for the values null, and sends no input', async () => {
    const { hub, input } = sendHub()

    expect(await toolsFor(input).send('move', null as never)).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.record()).toEqual([])
  })

  it('sends a payload with no key values for a call with no values', async () => {
    const calls: Input[] = []
    const port: InputPort = {
      submit: (message) => {
        calls.push(message)
        return Promise.resolve({ ok: true, seq: 1 })
      },
    }
    await toolsFor(port).send('move')
    await toolsFor(port).send('move', undefined)

    const payload = { component: cid(E1, CT), name: 'move' }
    expect(calls.map((call) => call.payload)).toStrictEqual([payload, payload])
  })

  it('gives not-permitted with no input port', async () => {
    expect(await toolsFor(undefined).send('reset-title')).toEqual({ ok: false, reason: 'not-permitted', problems: [] })
  })

  it('gives the refusal of the hub with its problems', async () => {
    const problems = [{ message: 'No handler.' }]
    const port: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'invalid', problems }) }
    expect(await toolsFor(port).send('reset-title')).toEqual({ ok: false, reason: 'invalid', problems })
  })
})

describe('createViewTools with a remote port', () => {
  it('sends two inputs in order, and each call has its own outcome', async () => {
    const { hub } = world()
    const { port } = await remote(hub)
    const tools = toolsFor(port)

    const first = tools.setField('title', 'first')
    const second = tools.setField('title', 'second')
    const outcomes = await Promise.all([first, second])

    expect(outcomes).toEqual([
      { ok: true, seq: 1 },
      { ok: true, seq: 2 },
    ])
    expect(hub.record().map((entry) => (entry.payload as { value: string }).value)).toEqual(['first', 'second'])
    expect(titleOf(hub)).toBe('second')
  })

  it('gives not-running and sends no message when the link ended before the call', async () => {
    const { hub } = world()
    const { link, port, sent } = await remote(hub)
    link.close()
    await link.closed
    const before = sent.length

    expect(await toolsFor(port).setField('title', 'x')).toEqual({ ok: false, reason: 'not-running', problems: [] })
    expect(sent).toHaveLength(before)
    expect(hub.record()).toEqual([])
  })

  it('gives unknown, does not reject, and sends nothing again when the link ends while an input waits', async () => {
    const { hub } = world()
    const { link, port, sent } = await remote(hub)
    const tools = toolsFor(port)
    const waiting = tools.setField('title', 'x')
    const count = sent.length
    link.close()

    expect(await waiting).toEqual({ ok: false, reason: 'unknown', problems: [] })
    expect(sent).toHaveLength(count)
    expect(await tools.setField('title', 'y')).toMatchObject({ ok: false, reason: 'not-running' })
    expect(sent).toHaveLength(count)
  })

  it('gives failed when the result holds an error', async () => {
    const { hub } = world()
    const { port } = await remote(hub)
    expect(await toolsFor(port).submit({ type: 'boom/go' })).toEqual({ ok: false, reason: 'failed', problems: [] })
  })
})

describe('RESERVED_PROP_NAMES', () => {
  it('holds wishem and key', () => {
    expect(RESERVED_PROP_NAMES).toEqual(['wishem', 'key'])
  })
})

describe('stubViewTools', () => {
  it('gives the outcome ok with the number of the call by default', async () => {
    const { tools } = stubViewTools()
    expect(await tools.setField('a', 1)).toEqual({ ok: true, seq: 1 })
    expect(await tools.submit({ type: 'a/b' })).toEqual({ ok: true, seq: 2 })
  })

  it('gives a fixed outcome', async () => {
    const outcome = { ok: false, reason: 'not-running', problems: [] } as const
    const { tools } = stubViewTools(outcome)
    expect(await tools.setField('a', 'x')).toBe(outcome)
  })

  it('gives the outcome of a function', async () => {
    const { tools } = stubViewTools((call) =>
      call.kind === 'setField' ? { ok: true, seq: 9 } : { ok: false, reason: 'invalid', problems: [] },
    )
    expect(await tools.setField('a', 'x')).toEqual({ ok: true, seq: 9 })
    expect(await tools.submit({ type: 'a/b' })).toMatchObject({ ok: false })
  })

  it('gives a promise that never settles when the function gives one', async () => {
    const { tools } = stubViewTools(() => new Promise(() => undefined))
    let settled = false
    void tools.setField('a', 'x').then(() => {
      settled = true
    })
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(settled).toBe(false)
  })

  it('records the input of submit as the same object', async () => {
    const { tools, calls } = stubViewTools()
    const input = { type: 'a/b', payload: 1 }
    await tools.submit(input)
    expect(calls[0]).toHaveProperty('input', input)
    expect((calls[0] as { input: unknown }).input).toBe(input)
  })

  it('lists the calls in order', async () => {
    const { tools, calls } = stubViewTools()
    await tools.setField('title', 'a')
    await tools.submit({ type: 'a/b', payload: 1 })
    await tools.setField('done', true)

    const expected: ViewToolsCall[] = [
      { kind: 'setField', name: 'title', value: 'a' },
      { kind: 'submit', input: { type: 'a/b', payload: 1 } },
      { kind: 'setField', name: 'done', value: true },
    ]
    expect(calls).toEqual(expected)
  })

  it('records send as a call with the name, in the order of all calls', async () => {
    const { tools, calls } = stubViewTools()
    await tools.setField('title', 'a')
    expect(await tools.send('reset-title')).toEqual({ ok: true, seq: 2 })

    const expected: ViewToolsCall[] = [
      { kind: 'setField', name: 'title', value: 'a' },
      { kind: 'send', name: 'reset-title' },
    ]
    expect(calls).toEqual(expected)
  })

  it('records the values of a direction', async () => {
    const { tools, calls } = stubViewTools()
    await tools.send('move', { x: 1, y: 0 })

    expect(calls).toStrictEqual([{ kind: 'send', name: 'move', values: { x: 1, y: 0 } }])
  })

  it('records the values of the time of the call', async () => {
    const { tools, calls } = stubViewTools()
    const values = { x: 1 }
    await tools.send('move', values)
    values.x = -1
    await tools.send('move', values)

    expect(calls).toStrictEqual([
      { kind: 'send', name: 'move', values: { x: 1 } },
      { kind: 'send', name: 'move', values: { x: -1 } },
    ])
  })

  it('records no key values for a send with no values', async () => {
    const { tools, calls } = stubViewTools()
    await tools.send('reset-title')

    expect(calls).toStrictEqual([{ kind: 'send', name: 'reset-title' }])
  })

  it('gives the outcome that the test selects for send', async () => {
    const { tools } = stubViewTools((call) =>
      call.kind === 'send' ? { ok: false, reason: 'invalid', problems: [] } : { ok: true, seq: 1 },
    )
    expect(await tools.send('x')).toMatchObject({ ok: false })
  })
})

describe('sendInput', () => {
  it('gives the outcome ok of the hub for an accepted input', async () => {
    const { hub, input } = world()
    const first = await sendInput(input, { type: 'time/set-running', payload: true })
    const second = await sendInput(input, { type: 'time/set-running', payload: false })

    if (!first.ok || !second.ok) {
      throw new Error('The hub refused an input.')
    }
    expect(second.seq).toBe(first.seq + 1)
    expect(hub.record()).toHaveLength(2)
  })

  it('gives the refusal of the hub for a refused input', async () => {
    const { input } = world()
    expect(await sendInput(input, { type: 'nothing/here' })).toMatchObject({ ok: false, reason: 'unknown-type' })
  })

  it('gives unknown for a LinkClosedError', async () => {
    const port: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
    expect(await sendInput(port, { type: 'a/b' })).toEqual({ ok: false, reason: 'unknown', problems: [] })
  })

  it('gives failed for each other error', async () => {
    const port: InputPort = { submit: () => Promise.reject(new Error('boom')) }
    expect(await sendInput(port, { type: 'a/b' })).toEqual({ ok: false, reason: 'failed', problems: [] })
  })

  it('gives not-permitted with no port, and calls no submit', async () => {
    expect(await sendInput(undefined, { type: 'a/b' })).toEqual({ ok: false, reason: 'not-permitted', problems: [] })
  })
})

describe('assetComponent and bytesUrl of createViewTools', () => {
  const IMAGE = 'ct_aaaaaaaa-0000-4000-8000-0000000000a1'
  const OTHER = 'ct_aaaaaaaa-0000-4000-8000-0000000000a2'
  const A1 = 'a_aaaaaaaa-0000-4000-8000-0000000000b1'
  const A2 = 'a_aaaaaaaa-0000-4000-8000-0000000000b2'
  const A3 = 'a_aaaaaaaa-0000-4000-8000-0000000000b3'
  const HASH = `sha256-${'b'.repeat(64)}`
  const first = { id: 'c_00000000-0000-4000-8000-0000000000c1', type: IMAGE, enabled: true, fields: { h: 'one' } }
  const second = { id: 'c_00000000-0000-4000-8000-0000000000c2', type: IMAGE, enabled: true, fields: { h: 'two' } }
  const off = { id: 'c_00000000-0000-4000-8000-0000000000c3', type: OTHER, enabled: false, fields: {} }
  const assets = [
    { id: A1, enabled: true, components: [off, first, second] },
    { id: A2, enabled: false, components: [{ ...first, id: 'c_00000000-0000-4000-8000-0000000000c4' }] },
    { id: A3, enabled: true, components: [off] },
  ]
  const make = () => {
    const sent: unknown[] = []
    const input: InputPort = {
      submit: (message) => {
        sent.push(message)
        return Promise.resolve({ ok: true, seq: 1 })
      },
    }
    const tools = createViewTools({
      input,
      component: cid(E1, CT),
      definition,
      props,
      assets,
      bytesUrl: (hash) => (typeof hash === 'string' ? `u/${hash}` : undefined),
    })
    return { tools, sent }
  }

  it('gives the first enabled component of the type in the enabled asset', () => {
    expect(make().tools.assetComponent(A1, IMAGE)).toBe(first)
  })

  it('gives no value for each case that has no component, and sends no input', () => {
    const { tools, sent } = make()
    const cases: [unknown, string][] = [
      [E1, IMAGE],
      ['a_unknown', IMAGE],
      [A2, IMAGE],
      [A3, IMAGE],
      [A3, OTHER],
      [A1, 'ct_unknown'],
      [undefined, IMAGE],
      [5, IMAGE],
      [[A1], IMAGE],
      [true, IMAGE],
    ]
    for (const [asset, type] of cases) {
      expect(tools.assetComponent(asset as never, type)).toBeUndefined()
    }
    expect(sent).toEqual([])
    // Control: the same tools find a component for a valid asset.
    expect(tools.assetComponent(A1, IMAGE)).toBeDefined()
  })

  it('gives no component when no list of assets is given', () => {
    const tools = createViewTools({ input: undefined, component: cid(E1, CT), definition, props })
    expect(tools.assetComponent(A1, IMAGE)).toBeUndefined()
  })

  it('gives the function bytesUrl of the target, and no value when the target has none', () => {
    expect(make().tools.bytesUrl(HASH)).toBe(`u/${HASH}`)
    expect(toolsFor().bytesUrl(HASH)).toBeUndefined()
  })
})

describe('stubViewTools with images', () => {
  it('gives no value by default and records no call', () => {
    const { tools, calls } = stubViewTools()
    expect(tools.assetComponent('a', 'ct')).toBeUndefined()
    expect(tools.bytesUrl('sha256-x')).toBeUndefined()
    expect(calls).toEqual([])
  })

  it('gives the results of the given functions and records no call', () => {
    const component = { id: 'c', type: 'ct', enabled: true, fields: {} }
    const { tools, calls } = stubViewTools(undefined, {
      assetComponent: (asset, type) => (asset === 'a' && type === 'ct' ? component : undefined),
      bytesUrl: (hash) => `http://x/${String(hash as string | undefined)}`,
    })
    expect(tools.assetComponent('a', 'ct')).toBe(component)
    expect(tools.assetComponent('b', 'ct')).toBeUndefined()
    expect(tools.bytesUrl('h')).toBe('http://x/h')
    expect(calls).toEqual([])
  })

  it('uses the default for the function that the images leave out', () => {
    const { tools } = stubViewTools(undefined, { bytesUrl: () => 'u' })
    expect(tools.assetComponent('a', 'ct')).toBeUndefined()
  })
})
