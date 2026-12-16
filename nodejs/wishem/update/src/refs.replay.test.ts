import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { UPDATE_ID, createUpdate } from './update.js'

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const C_SPRITE = 'c_22222222-2222-4222-8222-222222222222'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
    { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        {
          id: 'c_11111111-1111-4111-8111-111111111111',
          type: GENERATOR,
          enabled: true,
          fields: { [TARGET]: C_SPRITE },
        },
      ],
    },
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: {} }],
    },
  ],
}

/**
 * The first tick writes `H1` through the reference, and each later tick writes `H2`.
 */
const script: LoadedScript = {
  name: 'Generator',
  code: '',
  componentType: GENERATOR,
  props: { target: TARGET },
  handlers: {
    'time/advance': (_props, { event }) => ({
      through: { target: { image: event.type === 'time/advance' && event.ticks === 1 ? H1 : H2 } },
    }),
  },
}

const open = (record?: HubRecord) => {
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    ...createUpdate({ store: createStore({ model, byteIndex: 'bytes' }), scripts: [script], byteIndex: 'bytes' }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record ? { record } : {}) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const image = () =>
    (hub.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === C_SPRITE)?.fields[IMAGE]
  return { hub, input, image }
}

const run = async () => {
  const first = open()
  await first.input.submit({ type: 'update/start' })
  await first.input.submit(timeInputs.advance(50))
  await first.input.submit(timeInputs.advance(50))
  return first
}

describe('a write through a reference follows the record', () => {
  it('gives H1 after a rewind to the state after the write of H1, with the write of H2 after it', async () => {
    const first = await run()
    expect(first.image()).toBe(H2)
    await first.input.submit(hubInputs.rewind(2))
    expect(first.image()).toBe(H1)
  })

  it('gives equal parts store and update in a replay in a new hub', async () => {
    const first = await run()
    const second = open({ start: first.hub.recordStart(), inputs: first.hub.record() })
    expect(second.image()).toBe(H2)
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect(second.hub.read()[UPDATE_ID]).toEqual(first.hub.read()[UPDATE_ID])
  })
})
