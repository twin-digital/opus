import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type HubRecord } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import * as path from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model = (): Model => ({
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 5 } }] }],
})

const open = (result: unknown, record?: HubRecord) => {
  const script: LoadedScript = {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: { 'time/advance': () => result as never },
  }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: model() }), scripts: [script] })],
    checkpointInterval: 1000,
    ...(record ? { record } : {}),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input }
}

const fault = (hub: ReturnType<typeof open>['hub']) => (hub.read()[UPDATE_ID] as UpdatePart).fault

describe('the keys of a handler result', () => {
  it.each([
    ['constructor', { constructor: 1 }, 'The prop "constructor" is not in the prop map.'],
    ['toString', { toString: undefined }, 'The prop "toString" is not in the prop map.'],
    ['__proto__', JSON.parse('{"__proto__": 1}') as unknown, 'The prop "__proto__" is not in the prop map.'],
  ])(
    'fails the handler for the inherited name %s, also after a replay and a rewind',
    async (_name, result, message) => {
      const { hub, input } = open(result)
      await input.submit({ type: 'update/start' })
      await input.submit(timeInputs.advance(50))
      expect(fault(hub)).toMatchObject({ script: 'Thing', message })
      const replay = open(result, { start: hub.recordStart(), inputs: hub.record() })
      expect(replay.hub.read()).toEqual(hub.read())
      await input.submit(hubInputs.rewind(1))
      expect(fault(hub)).toBeNull()
      await input.submit(timeInputs.advance(50))
      expect(fault(hub)).toMatchObject({ message })
    },
  )

  const runWith = async (result: unknown) => {
    const { hub, input } = open(result)
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    await input.submit(timeInputs.advance(50))
    return hub
  }
  const count = (hub: ReturnType<typeof open>['hub']) =>
    (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]

  class Counter {
    count = 6
  }
  const revocable = Proxy.revocable({}, {})
  revocable.revoke()
  const throwing = {
    count: 6,
    get [Symbol.toStringTag](): string {
      throw new Error('tag')
    },
  }

  it.each([
    ['a class instance', () => new Counter()],
    ['a class instance of another realm', () => runInNewContext('new (class { count = 6 })()') as unknown],
    ['an object with a custom prototype', () => Object.assign(Object.create({ other: 1 }) as object, { count: 6 })],
    ['a Proxy of a class instance', () => new Proxy(new Counter(), {})],
    ['a frozen object', () => Object.freeze({ count: 6 })],
    ['an object with no prototype', () => Object.assign(Object.create(null) as object, { count: 6 })],
    ['a Proxy of a plain object', () => new Proxy({ count: 6 }, {})],
    [
      'a Map with the tag Object',
      () =>
        Object.defineProperty(Object.assign(new Map(), { count: 6 }), Symbol.toStringTag, {
          value: 'Object',
        }) as unknown,
    ],
  ])('accepts %s with own props', async (_name, make) => {
    const hub = await runWith(make())
    expect(fault(hub)).toBeNull()
    expect(count(hub)).toBe(6)
  })

  it.each([
    ['an array', () => [1]],
    ['a Map', () => new Map([['count', 1]])],
    ['an Error', () => new Error('x')],
    ['a RegExp', () => /x/u],
    ['a function', () => () => 1],
    ['a Date', () => new Date(0)],
    ['an object of another realm that is a Map', () => runInNewContext('new Map()') as unknown],
    ['an object with the tag Color', () => ({ count: 6, [Symbol.toStringTag]: 'Color' })],
    ['a module namespace', () => path],
  ])('fails the handler for %s', async (_name, make) => {
    const hub = await runWith(make())
    expect(fault(hub)).toMatchObject({ message: 'The handler gives no object.' })
    expect(count(hub)).toBe(5)
  })

  it('gives the fault of the script for a toStringTag that throws and for a revoked Proxy', async () => {
    for (const result of [throwing, revocable.proxy]) {
      const hub = await runWith(result)
      expect(fault(hub)).toMatchObject({ script: 'Thing' })
      expect(count(hub)).toBe(5)
    }
  })

  it('fails the handler for the key newAssets, with no write of the handler', async () => {
    const hub = await runWith({ count: 6, newAssets: [] })
    expect(fault(hub)).toMatchObject({ message: 'The key "newAssets" is only for the result of a task.' })
    expect(count(hub)).toBe(5)
    expect((hub.read().store as Model).assets).toEqual([])
  })

  it('accepts an object with no prototype', async () => {
    const { hub, input } = open(Object.assign(Object.create(null) as object, { count: 6 }))
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(fault(hub)).toBeNull()
    expect((hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]).toBe(6)
  })
})
