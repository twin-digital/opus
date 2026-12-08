import { describe, expect, it } from 'vitest'
import { createHub } from '../hub.js'
import type { Hub, IoSubsystem, ModelSubsystem } from '../types.js'
import { createChannelPair } from './channel.js'
import { serveLink } from './serve-link.js'
import type { ServeLinkOptions } from './serve-link.js'

const code: ModelSubsystem<{ files: string[] }> = {
  id: 'code',
  inputs: ['code/set-files'],
  initial: { files: [] },
  apply: (part, input) => ({ files: [...part.files, (input.payload as { name: string }).name] }),
}

const store: ModelSubsystem<{ fields: string[] }> = {
  id: 'store',
  inputs: ['store/set-field'],
  initial: { fields: [] },
  apply: (part, input) => ({ fields: [...part.fields, (input.payload as { name: string }).name] }),
}

const settle = async () => {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve()
  }
}

const keyboard = { id: 'keyboard', kind: 'input' } as const
const page = { id: 'page', kind: 'output' } as const
const setFiles = (name: string) => ({ type: 'code/set-files', payload: { name } })
const setField = (name: string) => ({ type: 'store/set-field', payload: { name } })
const REFUSAL = {
  ok: false,
  reason: 'not-permitted',
  problems: [{ message: 'The link does not permit the input code/set-files.' }],
}

const makeHub = () => {
  const hub = createHub({ subsystems: [code, store] })
  hub.start()
  return hub
}

const connect = (hub: Hub, options?: ServeLinkOptions) => {
  const [client, server] = createChannelPair()
  serveLink(hub, server, options)
  const messages: Record<string, unknown>[] = []
  let closed = false
  client.onMessage((text) => messages.push(JSON.parse(text) as Record<string, unknown>))
  client.onClose(() => {
    closed = true
  })
  const send = (message: unknown) => {
    client.send(JSON.stringify(message))
  }
  return { send, messages, isClosed: () => closed }
}

const joined = async (hub: Hub, options: ServeLinkOptions | undefined, ...subsystems: IoSubsystem[]) => {
  const link = connect(hub, options)
  link.send({ t: 'hello', protocol: 2, subsystems })
  await settle()
  expect(link.messages[0]?.t).toBe('welcome')
  return link
}

const REFUSED = { refusedInputs: ['code/set-files'] }

describe('refusedInputs', () => {
  it('answers a refused type with not-permitted, keeps the record, and keeps the link open', async () => {
    const hub = makeHub()
    const link = await joined(hub, REFUSED, keyboard)
    link.send({ t: 'submit', request: 1, subsystem: 'keyboard', input: setFiles('a') })
    await settle()
    expect(link.messages[1]).toEqual({ t: 'result', request: 1, result: REFUSAL })
    expect(hub.record()).toHaveLength(0)
    expect(link.isClosed()).toBe(false)
    link.send({ t: 'submit', request: 2, subsystem: 'keyboard', input: setField('b') })
    await settle()
    expect(link.messages.at(-1)).toEqual({ t: 'result', request: 2, result: { ok: true, seq: 1 } })
    expect(hub.read().code).toEqual({ files: [] })
  })

  it('accepts the refused type from a subsystem in the process of the hub, and sends applied to each client', async () => {
    const hub = makeHub()
    const link = await joined(hub, REFUSED, keyboard)
    const local = hub.attach({ id: 'code-files', kind: 'input' })
    await local.submit(setFiles('a'))
    await settle()
    expect(link.messages.map((m) => m.t)).toEqual(['welcome', 'applied'])
    expect(hub.read().code).toEqual({ files: ['a'] })
  })

  it('lets a client send each type when no type is named', async () => {
    const hub = makeHub()
    let count = 0
    for (const options of [undefined, {}, { refusedInputs: [] }]) {
      count += 1
      const id = `k${String(count)}`
      const link = await joined(hub, options, { id, kind: 'input' })
      link.send({ t: 'submit', request: 1, subsystem: id, input: setFiles('a') })
      await settle()
      expect(link.messages.at(-1)).toMatchObject({ t: 'result', result: { ok: true } })
    }
    expect(hub.record()).toHaveLength(3)
  })

  it('refuses the type for a subsystem that the hello did not name', async () => {
    const hub = makeHub()
    const link = await joined(hub, REFUSED, keyboard)
    link.send({ t: 'submit', request: 1, subsystem: 'unknown', input: setFiles('a') })
    await settle()
    expect(link.messages[1]).toEqual({ t: 'result', request: 1, result: REFUSAL })
    expect(hub.record()).toHaveLength(0)
  })

  it('refuses the type for an output subsystem', async () => {
    const hub = makeHub()
    const link = await joined(hub, REFUSED, page)
    link.send({ t: 'submit', request: 1, subsystem: 'page', input: setFiles('a') })
    await settle()
    expect(link.messages[1]).toEqual({ t: 'result', request: 1, result: REFUSAL })
  })

  it('refuses the type on each of two links', async () => {
    const hub = makeHub()
    const first = await joined(hub, REFUSED, keyboard)
    const second = await joined(hub, REFUSED, { id: 'keyboard-2', kind: 'input' })
    first.send({ t: 'submit', request: 1, subsystem: 'keyboard', input: setFiles('a') })
    second.send({ t: 'submit', request: 1, subsystem: 'keyboard-2', input: setFiles('b') })
    await settle()
    expect(first.messages[1]).toEqual({ t: 'result', request: 1, result: REFUSAL })
    expect(second.messages[1]).toEqual({ t: 'result', request: 1, result: REFUSAL })
    expect(hub.record()).toHaveLength(0)
  })

  it('gives no input to the hub on a link that hub.stop() closed', async () => {
    const hub = makeHub()
    const link = await joined(hub, REFUSED, keyboard)
    hub.stop()
    await settle()
    link.send({ t: 'submit', request: 1, subsystem: 'keyboard', input: setFiles('a') })
    await settle()
    expect(hub.record()).toHaveLength(0)
    expect(link.messages.some((m) => m.t === 'result' && (m.result as { ok: boolean }).ok)).toBe(false)
  })
})
