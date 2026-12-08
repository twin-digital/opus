import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createHub } from '../hub.js'
import { hubInputs } from '../names.js'
import type { Hub, IoSubsystem, JoinedState, ModelSubsystem, RemotePort } from '../types.js'
import { createChannelPair } from './channel.js'
import type { Channel, WebSocketLike } from './channel.js'
import { connectLink } from './connect-link.js'
import { malformedPatches, patchExamples } from './examples.js'
import { LinkClosedError, LinkRefusedError, openLink } from './open-link.js'
import { serveLink } from './serve-link.js'

const page: IoSubsystem = { id: 'page', kind: 'output' }
const controls: IoSubsystem = { id: 'page-controls', kind: 'input' }

const settle = async () => {
  for (let i = 0; i < 30; i++) {
    await Promise.resolve()
  }
}

interface Entity {
  id: string
  fields: { x: number; y: number }
}

interface Entities {
  entities: Entity[]
}

const makeEntities = (count: number): Entities => ({
  entities: Array.from({ length: count }, (_item, index) => ({ id: `e${String(index)}`, fields: { x: index, y: 0 } })),
})

type StoreChange = { op: 'set'; index: number; x: number } | { op: 'add'; id: string } | { op: 'remove'; index: number }

const entityStore = (count: number): ModelSubsystem<Entities> => ({
  id: 'store',
  inputs: ['store/change'],
  initial: makeEntities(count),
  apply: (part, input) => {
    const change = input.payload as StoreChange
    if (change.op === 'add') {
      return { entities: [...part.entities, { id: change.id, fields: { x: 0, y: 0 } }] }
    }
    if (change.op === 'remove') {
      return { entities: part.entities.filter((_entity, index) => index !== change.index) }
    }
    return {
      entities: part.entities.map((entity, index) =>
        index === change.index ? { ...entity, fields: { ...entity.fields, x: change.x } } : entity,
      ),
    }
  },
})

const storeInput = (change: StoreChange) => ({ type: 'store/change', payload: change })

const time: ModelSubsystem<{ ticks: number }> = {
  id: 'time',
  inputs: ['time/tick'],
  initial: { ticks: 0 },
  apply: (part) => ({ ticks: part.ticks + 1 }),
}

/**
 * A model subsystem that replaces its part with a copy of the payload.
 */
const replaced = (id: string, initial: unknown): ModelSubsystem => ({
  id,
  inputs: [`${id}/replace`],
  initial,
  apply: (_part, input) => JSON.parse(JSON.stringify(input.payload)) as unknown,
})

const makeHub = (models: ModelSubsystem[] = [entityStore(2), time]) => {
  const hub = createHub({ subsystems: models })
  hub.start()
  return hub
}

/**
 * A client that sends raw messages to `serveLink`.
 */
const connectClient = (hub: Hub) => {
  const [client, server] = createChannelPair()
  serveLink(hub, server)
  const messages: Record<string, unknown>[] = []
  const state = { closed: false }
  client.onMessage((text) => messages.push(JSON.parse(text) as Record<string, unknown>))
  client.onClose(() => {
    state.closed = true
  })
  const send = async (message: unknown) => {
    client.send(JSON.stringify(message))
    await settle()
  }
  return { send, messages, state }
}

const hello = (protocol: number, ...subsystems: { id: string; kind: string }[]) => ({
  t: 'hello',
  protocol,
  subsystems,
})

/**
 * Remote ports on a real hub, with each message of the hub side.
 */
const connectPorts = async (hub: Hub) => {
  const [client, server] = createChannelPair()
  const messages: Record<string, unknown>[] = []
  serveLink(hub, {
    ...server,
    send: (text) => {
      messages.push(JSON.parse(text) as Record<string, unknown>)
      server.send(text)
    },
  })
  const link = await openLink(client, [page, controls])
  return { link, messages, output: link.ports.page, input: link.ports['page-controls'] }
}

/**
 * A remote port against a hub side that the test plays by hand.
 */
const connectRaw = async (state: JoinedState, seq = 0) => {
  const [client, server] = createChannelPair()
  const counts = { clientClose: 0 }
  server.onMessage(() => undefined)
  const spy: Channel = {
    ...client,
    close: () => {
      counts.clientClose++
      client.close()
    },
  }
  const opening = openLink(spy, [page, controls])
  const send = (message: unknown) => {
    server.send(JSON.stringify(message))
  }
  send({ t: 'welcome', protocol: 2, status: 'running', seq, state })
  const link = await opening
  return { link, send, server, counts, read: () => link.ports.page.read() }
}

const applied = (seq: number, changes: { parts?: unknown; patches?: unknown } = {}) => ({
  t: 'applied',
  input: { seq, source: 'other', type: 'x/y', payload: null },
  parts: {},
  patches: {},
  ...changes,
})

const textOfParts = (state: JoinedState) => Object.entries(state).map(([id, part]) => [id, JSON.stringify(part)])

describe('The client starts a link with a hello message', () => {
  it('A page with two subsystems', async () => {
    const hub = makeHub()
    const client = connectClient(hub)
    await client.send(hello(2, page, controls))
    expect(client.messages).toEqual([expect.objectContaining({ t: 'welcome', protocol: 2 })])
    expect(() => hub.attach(page)).toThrow()
    expect(() => hub.attach(controls)).toThrow()
  })

  it('A message before the hello', async () => {
    const client = connectClient(makeHub())
    await client.send({ t: 'submit', request: 1, subsystem: 'page-controls', input: { type: 'time/tick' } })
    expect(client.messages).toEqual([expect.objectContaining({ t: 'refused', reason: 'malformed' })])
    expect(client.state.closed).toBe(true)
  })
})

describe('The hub side refuses a hello that it cannot serve', () => {
  it('A client with a newer protocol', async () => {
    const client = connectClient(makeHub())
    await client.send(hello(3, page))
    expect(client.messages).toEqual([expect.objectContaining({ t: 'refused', reason: 'version', supported: [2] })])
    expect(client.state.closed).toBe(true)
  })

  it('One ID of two is in use', async () => {
    const hub = makeHub()
    hub.attach({ id: 'keyboard', kind: 'input' })
    const client = connectClient(hub)
    await client.send(hello(2, page, { id: 'keyboard', kind: 'input' }))
    expect(client.messages).toEqual([expect.objectContaining({ t: 'refused', reason: 'id-in-use' })])
    expect(() => hub.attach(page)).not.toThrow()
  })

  it('A model subsystem', async () => {
    const client = connectClient(makeHub())
    await client.send(hello(2, { id: 'extra', kind: 'model' }))
    expect(client.messages).toEqual([expect.objectContaining({ t: 'refused', reason: 'unsupported' })])
  })

  it('The reserved ID', async () => {
    const client = connectClient(makeHub())
    await client.send(hello(2, { id: 'hub', kind: 'input' }))
    expect(client.messages).toEqual([expect.objectContaining({ t: 'refused', reason: 'id-in-use' })])
  })
})

describe('The hub side supports only version 2', () => {
  it('A client with the old protocol', async () => {
    const hub = makeHub()
    const client = connectClient(hub)
    await client.send(hello(1, page))
    expect(client.messages).toEqual([
      { t: 'refused', reason: 'version', message: 'The hub supports protocol version 2, not 1.', supported: [2] },
    ])
    expect(client.state.closed).toBe(true)
    expect(() => hub.attach(page)).not.toThrow()
  })
})

describe('An applied message holds the input and the parts that changed', () => {
  it('An input changes one part of two', async () => {
    const { input, messages } = await connectPorts(makeHub())
    await input.submit({ type: 'time/tick' })
    expect(messages[1]).toEqual({
      t: 'applied',
      input: { seq: 1, source: 'page-controls', type: 'time/tick', payload: null },
      parts: {},
      patches: { time: { s: { ticks: 1 } } },
    })
  })

  it('A rewind on a link', async () => {
    const { input, output, messages } = await connectPorts(makeHub())
    const states: JoinedState[] = []
    for (const x of [10, 11, 12, 13]) {
      await input.submit(storeInput({ op: 'set', index: 0, x }))
      states.push(output.read())
    }
    const before = messages.length
    await input.submit(hubInputs.rewind(2))
    expect(messages[before]).toMatchObject({ t: 'applied', input: { seq: 5, type: 'hub/rewind' } })
    expect(messages.slice(before).map((message) => message.t)).toEqual(['applied', 'result'])
    expect(output.read()).toEqual(states[1])
  })

  it('One field of a large part changes', async () => {
    const { input, messages } = await connectPorts(makeHub([entityStore(95), time]))
    await input.submit(storeInput({ op: 'set', index: 40, x: 500 }))
    expect(messages[1]).toMatchObject({
      parts: {},
      patches: { store: { p: { entities: { p: { '40': { p: { fields: { s: { x: 500 } } } } } } } } },
    })
    expect(JSON.stringify(messages[1])).not.toMatch(/"e\d+"/)
  })

  it('A new object with equal values', async () => {
    const { input, messages, output } = await connectPorts(makeHub([replaced('doc', { a: [1], b: { c: 2 } })]))
    const before = output.read()
    await input.submit({ type: 'doc/replace', payload: { a: [1], b: { c: 2 } } })
    expect(messages[1]).toMatchObject({ t: 'applied', input: { seq: 1 }, parts: {}, patches: {} })
    expect(output.read().doc).toBe(before.doc)
  })

  it('Two links of one hub', async () => {
    const hub = makeHub()
    const first = await connectPorts(hub)
    const [client, server] = createChannelPair()
    serveLink(hub, server)
    const second = await openLink(client, [{ id: 'other-page', kind: 'output' }])
    await first.input.submit({ type: 'time/tick' })
    await settle()
    expect(first.output.read().time).toEqual({ ticks: 1 })
    expect(second.ports['other-page'].read().time).toEqual({ ticks: 1 })
  })
})

describe('A remote port reports the end of its link', () => {
  /**
   * A hub side that answers the hello with one message.
   */
  const openRaw = (answer: unknown) => {
    const [client, server] = createChannelPair()
    const sent: unknown[] = []
    const state = { closed: false }
    server.onMessage((text) => {
      sent.push(JSON.parse(text))
      server.send(JSON.stringify(answer))
    })
    server.onClose(() => {
      state.closed = true
    })
    return { opening: openLink(client, [page]), sent, state }
  }

  it('The connection is lost', async () => {
    const { link, server, read } = await connectRaw({ time: { ticks: 3 } })
    const waiting = link.ports['page-controls'].submit({ type: 'time/tick' }).catch((error: unknown) => error)
    server.close()
    await link.closed
    expect(await waiting).toBeInstanceOf(LinkClosedError)
    expect(read()).toEqual({ time: { ticks: 3 } })
  })

  it('A missing input', async () => {
    const { link, send, counts } = await connectRaw({ time: { ticks: 4 } }, 4)
    send(applied(6))
    await settle()
    expect(counts.clientClose).toBe(1)
    await link.closed
  })

  it('A welcome with a different version', async () => {
    const raw = openRaw({ t: 'welcome', protocol: 3, status: 'running', seq: 0, state: {} })
    await expect(raw.opening).rejects.toBeInstanceOf(LinkClosedError)
    await settle()
    expect(raw.sent).toEqual([expect.objectContaining({ t: 'hello', protocol: 2 })])
    expect(raw.state.closed).toBe(true)
  })

  it('A hub side with the old protocol', async () => {
    const message = 'The hub supports protocol version 1, not 2.'
    const raw = openRaw({ t: 'refused', reason: 'version', message, supported: [1] })
    const failure = await raw.opening.catch((error: unknown) => error)
    expect(raw.sent).toEqual([expect.objectContaining({ t: 'hello', protocol: 2 })])
    expect(failure).toBeInstanceOf(LinkRefusedError)
    expect(failure).toMatchObject({ reason: 'version', supported: [1], message })
  })
})

describe('The protocol has a document for a client in a different language', () => {
  const document = readFileSync(new URL('../../LINK.md', import.meta.url), 'utf8')
  const section = (title: string) => document.split(/^(?=##+ )/m).find((text) => text.startsWith(`${title}\n`)) ?? ''

  it('A binary message', () => {
    expect(section('### The kind of message')).toMatch(/text message.*binary message.*`malformed`.*closes/s)
  })

  it('A JSON parser that gives only floating-point numbers', () => {
    expect(section('### The numbers')).toContain('the length `n` of a patch')
    expect(section('### The numbers')).toContain('Convert each such number to an integer')
  })
})

type Random = () => number

/**
 * The generator mulberry32.
 */
const seeded = (seed: number): Random => {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const below = (random: Random, limit: number) => Math.floor(random() * limit)

const NAMES = ['a', 'b', 'c', 'd', 'e', 'f', '1', '2']

const randomValue = (random: Random, depth: number): unknown => {
  const kind = below(random, depth > 0 ? 6 : 4)
  if (kind === 4) {
    return Array.from({ length: below(random, 4) }, () => randomValue(random, depth - 1))
  }
  if (kind === 5) {
    return Object.fromEntries(
      Array.from({ length: below(random, 4) }, () => [
        NAMES[below(random, NAMES.length)],
        randomValue(random, depth - 1),
      ]),
    )
  }
  return [below(random, 100), `t${String(below(random, 10))}`, random() < 0.5, null][kind]
}

const isContainer = (value: unknown): value is object => typeof value === 'object' && value !== null

/**
 * Gives a copy of a value with one change at some depth. Each value with no change is the same object.
 */
const change = (value: unknown, random: Random, depth = 4): unknown => {
  if (!isContainer(value)) {
    return randomValue(random, depth)
  }
  const isList = Array.isArray(value)
  const entries = Object.entries(value as Record<string, unknown>)
  const build = (next: [string, unknown][]): unknown =>
    isList ? next.map(([, item]) => item) : Object.fromEntries(next)
  const at = below(random, entries.length)
  if (entries.length > 0 && isContainer(entries[at][1]) && depth > 0 && random() < 0.7) {
    return build(entries.map(([key, item], index) => [key, index === at ? change(item, random, depth - 1) : item]))
  }
  const fresh = (): [string, unknown] => [NAMES[below(random, NAMES.length)], randomValue(random, Math.max(depth, 1))]
  if (entries.length > 6) {
    return build(entries.slice(0, 2))
  }
  switch (below(random, entries.length === 0 ? 2 : 6)) {
    case 0:
      return build([...entries, fresh()])
    case 1:
      return build([...entries.slice(0, at), fresh(), ...entries.slice(at)])
    case 2:
      return build(entries.map(([key, item], index) => [key, index === at ? randomValue(random, depth) : item]))
    case 3:
      return build(entries.filter((_entry, index) => index !== at))
    case 4:
      return build(entries.slice(0, at))
    default:
      return isList ? Object.fromEntries(entries) : entries.map(([, item]) => item)
  }
}

describe('The state of a remote port has the JSON text of the state of the hub', () => {
  const SEED = 1447

  it(`1,000 random inputs (seed ${String(SEED)})`, async () => {
    const shared: ModelSubsystem = {
      id: 'shared',
      inputs: ['shared/change'],
      initial: { a: { b: [1, 2], c: 'x' }, d: [{ e: 1 }] },
      apply: (part, input) => change(part, seeded((input.payload as { seed: number }).seed)),
    }
    const hub = makeHub([replaced('doc', { a: [1, { b: 2 }], c: {} }), shared])
    const { input, output, messages } = await connectPorts(hub)
    const random = seeded(SEED)
    let rewinds = 0
    const nextInput = (count: number) => {
      const kind = random()
      if (count > 1 && kind < 0.05) {
        const first = hub.recordStart().seq
        rewinds++
        return hubInputs.rewind(first + below(random, hub.seq - first + 1))
      }
      return kind < 0.5 ?
          { type: 'doc/replace', payload: change(hub.read().doc, random) }
        : { type: 'shared/change', payload: { seed: below(random, 2 ** 31) } }
    }
    for (let count = 1; count <= 1000; count++) {
      expect(await input.submit(nextInput(count))).toEqual({ ok: true, seq: count })
      expect(textOfParts(output.read()), `input ${String(count)}`).toEqual(textOfParts(hub.read()))
    }
    const holding = (key: 'parts' | 'patches') =>
      messages.filter((message) => message.t === 'applied' && Object.keys(message[key] as object).length > 0)
    expect(rewinds).toBeGreaterThan(20)
    expect(holding('parts').length).toBeGreaterThan(20)
    expect(holding('patches').length).toBeGreaterThan(200)
  })

  it('A key in the middle', async () => {
    const { input, output } = await connectPorts(makeHub([replaced('doc', { value: { a: 1, c: 3 } })]))
    await input.submit({ type: 'doc/replace', payload: { value: { a: 1, b: 2, c: 3 } } })
    expect(JSON.stringify(output.read().doc)).toBe('{"value":{"a":1,"b":2,"c":3}}')
  })

  it('A part changes its kind', async () => {
    const { input, output, messages } = await connectPorts(makeHub([replaced('doc', { a: 1 })]))
    await input.submit({ type: 'doc/replace', payload: [1] })
    expect(messages[1]).toMatchObject({ parts: { doc: [1] }, patches: {} })
    expect(output.read().doc).toEqual([1])
  })

  it('A new key of decimal digits', async () => {
    const { input, output, messages } = await connectPorts(makeHub([replaced('doc', { a: 1 })]))
    await input.submit({ type: 'doc/replace', payload: { a: 1, '1': 2 } })
    expect(messages[1]).toMatchObject({ parts: { doc: { '1': 2, a: 1 } }, patches: {} })
    expect(JSON.stringify(output.read().doc)).toBe('{"1":2,"a":1}')
  })

  it('A rewind of a large part', async () => {
    const hub = makeHub([entityStore(95), time])
    const { input, output } = await connectPorts(hub)
    let third = ''
    for (let count = 1; count <= 20; count++) {
      const changes: StoreChange[] = [
        { op: 'set', index: count, x: 1000 + count },
        { op: 'add', id: `n${String(count)}` },
        { op: 'remove', index: count },
      ]
      await input.submit(storeInput(changes[count % 3]))
      if (count === 3) {
        third = JSON.stringify(hub.read())
      }
    }
    expect(JSON.stringify(output.read())).not.toBe(third)
    await input.submit(hubInputs.rewind(3))
    expect(JSON.stringify(output.read())).toBe(third)
    expect(textOfParts(output.read())).toEqual(textOfParts(hub.read()))
  })
})

describe('A patch holds the changes of one part, and the keys and the indexes of a patch', () => {
  it.each(patchExamples)('$name', async ({ before, patch, after }) => {
    const { send, read, counts } = await connectRaw({ part: before })
    send(applied(1, { patches: { part: patch } }))
    await settle()
    expect(JSON.stringify(read().part)).toBe(JSON.stringify(after))
    expect(counts.clientClose).toBe(0)
  })
})

describe('A remote port keeps each object that a message did not change', () => {
  const initial = () => ({ store: makeEntities(2), time: { ticks: 0 } })
  const patchFirst = { store: { p: { entities: { p: { '0': { p: { fields: { s: { x: 9 } } } } } } } } }

  it('Two entities and one change', async () => {
    const { send, read } = await connectRaw(initial())
    const before = read()
    const old = before.store as Entities
    send(applied(1, { patches: patchFirst }))
    await settle()
    const next = read().store as Entities
    expect(next).not.toBe(old)
    expect(next.entities[0]).not.toBe(old.entities[0])
    expect(next.entities[1]).toBe(old.entities[1])
    expect(read().time).toBe(before.time)
    const objects = [read(), read().time, next, next.entities, ...next.entities, next.entities[1].fields]
    expect(objects.map((value) => Object.isFrozen(value))).not.toContain(false)
  })

  it('A reader keeps an old state', async () => {
    const { send, read } = await connectRaw(initial(), 4)
    const held = read()
    send(applied(5, { patches: patchFirst }))
    await settle()
    expect(read()).not.toEqual(initial())
    expect(held).toEqual(initial())
  })

  it('freezes each object of a whole part', async () => {
    const { send, read } = await connectRaw(initial())
    send(applied(1, { parts: { time: { deep: [{ value: 1 }] } } }))
    await settle()
    const { deep } = read().time as { deep: object[] }
    expect([read().time, deep, deep[0]].map((value) => Object.isFrozen(value))).not.toContain(false)
  })
})

describe('A remote port closes the connection for a patch that it cannot apply', () => {
  const expectEnd = async (state: JoinedState, message: unknown) => {
    const { link, send, read, counts } = await connectRaw(state)
    const listener = vi.fn()
    link.ports.page.subscribe(listener)
    const held = read()
    send(message)
    await settle()
    expect(counts.clientClose).toBe(1)
    await link.closed
    expect(listener).not.toHaveBeenCalled()
    expect(read()).toBe(held)
  }

  it('A patch for a key that does not exist', async () => {
    await expectEnd({ part: { a: { x: 1 } } }, applied(1, { patches: { part: { p: { b: { s: { x: 2 } } } } } }))
  })

  it('An index past the end', async () => {
    await expectEnd({ part: { list: [1, 2] } }, applied(1, { patches: { part: { p: { list: { s: { '2': 3 } } } } } }))
  })

  it('A longer list with a hole', async () => {
    const patch = { p: { list: { n: 3, s: { '2': 3 } } } }
    await expectEnd({ part: { list: [1] } }, applied(1, { patches: { part: patch } }))
  })

  it('An unknown key of a patch', async () => {
    await expectEnd({ part: { a: 1 } }, applied(1, { patches: { part: { x: 1 } } }))
  })

  it('An applied message of version 1', async () => {
    await expectEnd({ part: { a: 1 } }, applied(1, { parts: { part: { a: 2 } }, patches: undefined }))
  })

  it.each([
    ['no parts', { parts: undefined }],
    ['parts that are not an object', { parts: [] }],
    ['patches that are not an object', { patches: [] }],
    ['one ID in parts and patches', { parts: { part: { a: 2 } }, patches: { part: { s: { a: 3 } } } }],
    ['a patch for a part that the client does not have', { patches: { other: { s: { a: 2 } } } }],
    ['a patch for the part __proto__ that the client does not have', { patches: { ['__proto__']: { s: { a: 2 } } } }],
  ])('ends for %s', async (_name, changes) => {
    await expectEnd({ part: { a: 1 } }, applied(1, changes))
  })

  it('changes no part when a later patch of the message cannot apply', async () => {
    await expectEnd(
      { first: { a: 1 }, second: { a: 1 }, third: { a: 1 } },
      applied(1, { parts: { third: { a: 2 } }, patches: { first: { s: { a: 2 } }, second: { d: ['b'] } } }),
    )
  })

  it.each(malformedPatches)('ends for the example "$name"', async ({ before, patch }) => {
    await expectEnd({ part: before }, applied(1, { patches: { part: patch } }))
  })

  it('A new link after a bad patch', async () => {
    const hub = makeHub()
    const hubSides: Channel[] = []
    const createSocket = (): WebSocketLike => {
      const [client, server] = createChannelPair()
      serveLink(hub, server)
      hubSides.push(server)
      return {
        readyState: 1,
        send: (data) => {
          client.send(data)
        },
        close: () => {
          client.close()
        },
        addEventListener: (type, listener) => {
          if (type === 'message') {
            client.onMessage((data) => {
              listener({ data })
            })
          } else if (type === 'close') {
            client.onClose(() => {
              listener({})
            })
          }
        },
      }
    }
    const ports: RemotePort[] = []
    const welcomed: JoinedState[] = []
    const client = connectLink({
      url: 'ws://link.test/link',
      createSocket,
      subsystems: [{ prefix: 'page', kind: 'output' }],
      firstDelayMs: 0,
      onLink: ([port]) => {
        ports.push(port)
        welcomed.push(port.read())
      },
    })
    await vi.waitFor(() => {
      expect(ports).toHaveLength(1)
    })
    await hub.attach(controls).submit({ type: 'time/tick' })
    await settle()
    expect(ports[0].read()).toEqual(hub.read())
    hubSides[0].send(JSON.stringify(applied(2, { patches: { time: { x: 1 } } })))
    await vi.waitFor(() => {
      expect(ports).toHaveLength(2)
    })
    client.close()
    expect(hubSides).toHaveLength(2)
    expect(welcomed[1]).toEqual(hub.read())
    expect(welcomed[1]).not.toEqual(welcomed[0])
  })
})
