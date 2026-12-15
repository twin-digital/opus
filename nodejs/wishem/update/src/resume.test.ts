import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_RESUME, UPDATE_START, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: THING,
      label: 'Thing',
      fields: [
        { id: COLOR, label: 'color', type: 'string' },
        { id: COUNT, label: 'count', type: 'number' },
      ],
    },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [{ id: C1, type: THING, enabled: true, fields: { [COLOR]: '#ffffff', [COUNT]: 0 } }],
    },
  ],
}

type Handlers = LoadedScript['handlers']

const open = (handlers: Handlers, clock = false) => {
  const script: LoadedScript = {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { color: COLOR, count: COUNT },
    handlers,
  }
  const subsystems: ModelSubsystem[] = [
    ...(clock ? [createTime()] : []),
    ...createUpdate({ store: createStore({ model }), scripts: [script] }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const fields = () => (hub.read().store as Model).entities[0]?.components[0]?.fields
  return { hub, input, part, fields }
}

describe('update/resume', () => {
  it('clears a held fault and sends the held changed event', async () => {
    const seen: unknown[] = []
    let broken = true
    const { input, part } = open(
      {
        changed: (_props, context) => {
          seen.push(context.event)
          return undefined
        },
        'time/advance': () => {
          if (broken) {
            throw new Error('boom')
          }
          return undefined
        },
      },
      true,
    )
    await input.submit({ type: UPDATE_START })
    await input.submit(timeInputs.advance(50))
    expect(part().fault).not.toBeNull()
    await input.submit(storeInputs().setField({ component: C1, field: COLOR, value: '#000000' }))
    expect(part().missed?.changed[C1]).toEqual(['color'])
    broken = false
    expect((await input.submit({ type: UPDATE_RESUME })).ok).toBe(true)
    expect(part().fault).toBeNull()
    expect(part().missed).toBeNull()
    expect(seen).toEqual([{ type: 'changed', props: ['color'] }])
  })

  it('leaves the part time as it is', async () => {
    let broken = true
    const { hub, input, part } = open(
      {
        'time/advance': () => {
          if (broken) {
            throw new Error('boom')
          }
          return undefined
        },
      },
      true,
    )
    await input.submit({ type: UPDATE_START })
    await input.submit(timeInputs.advance(50))
    await input.submit(timeInputs.setRunning(false))
    const before = hub.read()[TIME_ID] as TimePart
    broken = false
    await input.submit({ type: UPDATE_RESUME })
    expect(part().fault).toBeNull()
    expect(hub.read()[TIME_ID]).toBe(before)
  })

  it('gives the same part object with no fault and no write', async () => {
    const { input, part } = open({})
    await input.submit({ type: UPDATE_START })
    const before = part()
    expect((await input.submit({ type: UPDATE_RESUME })).ok).toBe(true)
    expect(part()).toBe(before)
  })

  it('empties the writes after an input with a write, and the store does not apply them again', async () => {
    const { input, part, fields } = open({ changed: (props) => ({ count: (props.count as number) + 1 }) })
    await input.submit({ type: UPDATE_START })
    await input.submit(storeInputs().setField({ component: C1, field: COLOR, value: '#000000' }))
    expect(part().writes).toHaveLength(1)
    expect(fields()[COUNT]).toBe(1)
    await input.submit({ type: UPDATE_RESUME })
    expect(part().writes).toEqual([])
    expect(fields()[COUNT]).toBe(1)
  })
})
