import type { Model } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { connect, sampleProductModel, startFixture } from './test-support.js'
import type { Connection, Fixture } from './test-support.js'
import { newWishId } from './wish-id.js'

const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'

let fixture: Fixture | undefined
const connections: Connection[] = []

afterEach(async () => {
  for (const connection of connections.splice(0)) {
    await connection.close()
  }
  await fixture?.stop()
  fixture = undefined
})

const start = async (options: Parameters<typeof startFixture>[0] = {}) => {
  fixture = await startFixture({ product: await sampleProductModel(), ...options })
  return fixture
}

const open = async (f: Fixture, wish = newWishId()) => {
  const session = f.server.openSession(wish)
  const connection = await connect(session)
  connections.push(connection)
  return { session, connection }
}

const setColor = (connection: Connection, value: string) =>
  connection.client.callTool({
    name: 'setField',
    arguments: { target: 'product', component: COLOR_COMPONENT, field: COLOR_FIELD, value },
  })

describe('the source of a change', () => {
  it('is the wish ID of the session', async () => {
    const f = await start()
    const wish = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
    const { connection } = await open(f, wish)
    const result = await setColor(connection, '#b91c1c')
    expect(result.isError).not.toBe(true)
    expect(f.hub.record().map((input) => [input.type, input.source])).toEqual([['product/set-field', wish]])
  }, 30_000)
})

describe('two sessions', () => {
  it('give each input the wish ID of its own session', async () => {
    const f = await start()
    const first = await open(f)
    const second = await open(f)
    for (const { connection } of [first, second]) {
      const result = await connection.client.callTool({ name: 'addEntity', arguments: { target: 'product' } })
      expect(result.isError).not.toBe(true)
    }
    expect(f.hub.record().map((input) => [input.type, input.source])).toEqual([
      ['product/add-entity', first.session.wish],
      ['product/add-entity', second.session.wish],
    ])
  }, 30_000)
})

describe('a close during a call', () => {
  it('gives The wish session is closed. and sends no input', async () => {
    let reached: () => void = () => undefined
    const holding = new Promise<void>((resolve) => {
      reached = resolve
    })
    let release: () => void = () => undefined
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
    const f = await start({
      holdBeforeSubmit: async () => {
        reached()
        await released
      },
    })
    const { session, connection } = await open(f)
    const call = connection.client.callTool({ name: 'addEntity', arguments: { target: 'product' } })
    await holding
    await session.close()
    release()
    const result = await call
    expect(result.isError).toBe(true)
    expect(result.content).toEqual([{ type: 'text', text: 'The wish session is closed.' }])
    expect(f.hub.record()).toEqual([])
    expect((f.hub.read().product as Model).entities).toHaveLength(1)
  }, 30_000)
})

describe('a change before the close', () => {
  it('keeps the value in the part and the input with its source in the record', async () => {
    const f = await start()
    const { session, connection } = await open(f)
    const result = await setColor(connection, '#b91c1c')
    expect(result.isError).not.toBe(true)
    await session.close()
    const product = f.hub.read().product as Model
    expect(product.entities[0]?.components[1]?.fields[COLOR_FIELD]).toBe('#b91c1c')
    expect(f.hub.record().map((input) => [input.type, input.source])).toEqual([['product/set-field', session.wish]])
    expect(product.definitions.map((definition) => definition.id)).toContain(COUNTER)
  }, 30_000)
})
