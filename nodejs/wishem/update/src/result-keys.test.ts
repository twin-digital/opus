import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type HubRecord } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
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

  it('fails the handler for a result that is not a plain object', async () => {
    for (const result of [new Map([['count', 1]]), [1], new Date(0)]) {
      const { hub, input } = open(result)
      await input.submit({ type: 'update/start' })
      await input.submit(timeInputs.advance(50))
      expect(fault(hub)).toMatchObject({ message: 'The handler gives no object.' })
    }
  })

  it('accepts an object with no prototype', async () => {
    const { hub, input } = open(Object.assign(Object.create(null) as object, { count: 6 }))
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(fault(hub)).toBeNull()
    expect((hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]).toBe(6)
  })
})
