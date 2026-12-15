import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { StoreWrite, UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate, createUpdateSubsystem, createWritesStore } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }] }],
}

const scripts: LoadedScript[] = [
  {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: { 'time/advance': (props) => ({ count: (props.count as number) + 1 }) },
  },
]

const count = (state: Record<string, unknown>) => (state.store as Model).entities[0]?.components[0]?.fields[COUNT]

describe('the update subsystem and the wrapped store, one by one', () => {
  it('gives equal joined states in two hubs with the same inputs', async () => {
    const store = () => createStore({ model })
    const split = createHub({
      subsystems: [createTime(), createUpdateSubsystem({ store: store(), scripts }), createWritesStore(store())],
      checkpointInterval: 1000,
    })
    const joined = createHub({
      subsystems: [createTime(), ...createUpdate({ store: store(), scripts })],
      checkpointInterval: 1000,
    })
    const inputs = [{ type: 'update/start' }, timeInputs.advance(50), timeInputs.advance(50)]
    for (const hub of [split, joined]) {
      const port = hub.attach({ id: 'input', kind: 'input' })
      hub.start()
      for (const input of inputs) {
        await port.submit(input)
      }
    }
    expect(split.read()).toEqual(joined.read())
    expect(count(split.read())).toBe(2)
  })

  it('writes the value of a write of a stand-in update subsystem', async () => {
    const write: StoreWrite = {
      type: 'set-field',
      payload: { component: C1, field: COUNT, value: 7 },
      script: 'Thing',
    }
    const store = createStore({ model })
    const standIn: ModelSubsystem<UpdatePart> = {
      id: UPDATE_ID,
      inputs: [...store.inputs, 'update/start'],
      initial: {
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
      },
      apply: (part, input) => (input.type === 'update/start' ? { ...part, writes: [write] } : part),
    }
    const wrapped = createWritesStore(store)
    expect(wrapped.id).toBe('store')
    expect(wrapped.inputs).toEqual(expect.arrayContaining([...store.inputs, 'update/start']))
    const hub = createHub({ subsystems: [standIn, wrapped], checkpointInterval: 1000 })
    const port = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    expect(count(hub.read())).toBe(0)
    await port.submit({ type: 'update/start' })
    expect(count(hub.read())).toBe(7)
  })
})
