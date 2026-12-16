import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COLORED = 'ct_11111111-1111-4111-8111-111111111111'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const PHASE = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const definitions = (phase: boolean): Model['definitions'] => [
  {
    id: COLORED,
    label: 'Color',
    fields: [
      { id: COLOR, label: 'color', type: 'number' },
      ...(phase ? [{ id: PHASE, label: 'phase', type: 'number' as const }] : []),
    ],
  },
]

const model: Model = {
  assets: [],
  definitions: definitions(true),
  entities: [
    {
      id: E1,
      enabled: true,
      components: [{ id: C1, type: COLORED, enabled: true, fields: { [COLOR]: 0, [PHASE]: 7 } }],
    },
  ],
}

const WAIT = [{ script: 'Color', componentType: COLORED, missing: [{ prop: 'phase', field: PHASE }] }]

const color: LoadedScript = {
  name: 'Color',
  code: '',
  componentType: COLORED,
  props: { color: COLOR, phase: PHASE },
  handlers: { 'time/advance': (props) => ({ color: (props.color as number) + 1 }) },
}

const open = (record?: HubRecord) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [color] })],
    checkpointInterval: 1000,
    ...(record ? { record } : {}),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  const fields = () => (hub.read().store as Model).entities[0]?.components[0]?.fields
  return { hub, input, update, fields }
}

/**
 * The start, the removal of `PHASE`, two ticks, the return of `PHASE`, and one tick. The sequence numbers are 1 to 6.
 */
const play = async () => {
  const first = open()
  const parts: UpdatePart[] = []
  for (const next of [
    { type: 'update/start' },
    storeInputs().replaceDefinitions({ definitions: definitions(false) }),
    timeInputs.advance(50),
    timeInputs.advance(50),
    storeInputs().replaceDefinitions({ definitions: definitions(true) }),
    timeInputs.advance(50),
  ]) {
    await first.input.submit(next)
    parts.push(first.update())
  }
  return { first, parts }
}

describe('the waiting scripts follow the record', () => {
  it('holds the script from the input of the removal to the input of the return', async () => {
    const { first, parts } = await play()
    expect(parts.map((part) => part.waiting)).toEqual([[], WAIT, WAIT, WAIT, [], []])
    expect(first.fields()).toEqual({ [COLOR]: 1 })
  })

  it('holds no script after a rewind from a wait to the position before the removal', async () => {
    const { first } = await play()
    await first.input.submit(storeInputs().replaceDefinitions({ definitions: definitions(false) }))
    expect(first.update().waiting).toEqual(WAIT)
    await first.input.submit(hubInputs.rewind(1))
    expect(first.update().waiting).toEqual([])
    expect(first.fields()).toEqual({ [COLOR]: 0, [PHASE]: 7 })
  })

  it('holds the script again after a rewind to a position in the wait', async () => {
    const { first } = await play()
    expect(first.update().waiting).toEqual([])
    await first.input.submit(hubInputs.rewind(4))
    expect(first.update().waiting).toEqual(WAIT)
  })

  it('gives the same part update at each position of a replay', async () => {
    const { first, parts } = await play()
    const start = first.hub.recordStart()
    const inputs = first.hub.record()
    expect(inputs).toHaveLength(parts.length)
    for (const [index, part] of parts.entries()) {
      expect(open({ start, inputs: inputs.slice(0, index + 1) }).update()).toEqual(part)
    }
  })
})
