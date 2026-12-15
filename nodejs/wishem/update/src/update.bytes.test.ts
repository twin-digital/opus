import { TIME_ID, createTime, timeInputs } from '@thrashplay/wishem-clock'
import { byteIndexInputs, createByteIndex, createStore } from '@thrashplay/wishem-core'
import type { ByteEntry, Model } from '@thrashplay/wishem-core'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { UPDATE_ID, createUpdate } from './update.js'
import type { UpdatePart } from './part.js'

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const RING: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
const RING2: ByteEntry = { mediaType: 'image/png', size: 70, width: 3, height: 1 }

const IMAGE = 'ct_11111111-1111-4111-8111-111111111111'
const READER = 'ct_22222222-2222-4222-8222-222222222222'
const PICTURE = 'fld_11111111-1111-4111-8111-111111111111'
const WIDTH = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C_IMAGE = 'c_11111111-1111-4111-8111-111111111111'
const C_READER = 'c_22222222-2222-4222-8222-222222222222'

const model = (picture: string | undefined): Model => ({
  assets: [],
  definitions: [
    { id: IMAGE, label: 'Image', fields: [{ id: PICTURE, label: 'picture', type: 'bytes', accept: ['image/*'] }] },
    { id: READER, label: 'Reader', fields: [{ id: WIDTH, label: 'width', type: 'number' }] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: C_IMAGE, type: IMAGE, enabled: true, fields: picture === undefined ? {} : { [PICTURE]: picture } },
        { id: C_READER, type: READER, enabled: true, fields: {} },
      ],
    },
  ],
})

/**
 * The script of `Reader`: sets `width` to the width of the image of the `Image` component of its entity.
 */
const reader = (event: 'start' | 'time/advance'): LoadedScript => ({
  name: 'Reader',
  code: '',
  componentType: READER,
  props: { width: WIDTH },
  handlers: {
    [event]: (_props, context) => {
      const image = context.components(context.self.entity, IMAGE)[0]?.props?.picture
      return { width: typeof image === 'string' ? context.bytes(image)?.width : undefined }
    },
  },
})

const imageScript = (handlers: LoadedScript['handlers'] = {}): LoadedScript => ({
  name: 'Image',
  code: '',
  componentType: IMAGE,
  props: { picture: PICTURE },
  handlers,
})

const setup = (scripts: LoadedScript[], picture: string | undefined, options: { byteIndex?: boolean } = {}) => {
  const store = createStore({ model: model(picture) })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: RING } }),
    ...createUpdate({ store, scripts, ...(options.byteIndex === false ? {} : { byteIndex: 'bytes' }) }),
  ]
  const hub = createHub({ subsystems })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const width = () =>
    (hub.read().store as Model).entities[0]?.components.find((component) => component.id === C_READER)?.fields[WIDTH]
  return { hub, input, width }
}

describe('createUpdate: the byte index', () => {
  it('gives the width of an image to a handler of start', async () => {
    const { input, width } = setup([reader('start'), imageScript()], H1)
    expect(width()).toBeUndefined()
    expect(await input.submit({ type: 'update/start' })).toMatchObject({ ok: true })
    expect(width()).toBe(2)
  })

  it('gives an entry that an earlier input added to a handler of a tick', async () => {
    const { hub, input, width } = setup([reader('time/advance'), imageScript()], H2)
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(width()).toBeUndefined()
    await input.submit(byteIndexInputs('bytes').add({ hash: H2, ...RING2 }))
    await input.submit(timeInputs.advance(50))
    expect(width()).toBe(3)
    expect(hub.read()[TIME_ID]).toMatchObject({ ticks: 2 })
  })

  it('keeps the byte index in the lookups after a write of an earlier handler of the same input', async () => {
    const writer = imageScript({ start: () => ({ picture: H1 }) })
    const { input, width } = setup([writer, reader('start')], undefined)
    await input.submit({ type: 'update/start' })
    expect(width()).toBe(2)
  })

  it('gives no value when the update subsystem has no byte index', async () => {
    const { input, width } = setup([reader('start'), imageScript()], H1, { byteIndex: false })
    await input.submit({ type: 'update/start' })
    expect(width()).toBeUndefined()
  })
})

describe('createUpdate: a store with a byte index', () => {
  it('faults the handler and writes nothing when it writes a hash with no entry', async () => {
    const store = createStore({ model: model(H1), byteIndex: 'bytes' })
    const writer = imageScript({ start: () => ({ picture: H2 }) })
    const hub = createHub({
      subsystems: [
        createTime(),
        createByteIndex({ id: 'bytes', entries: { [H1]: RING } }),
        ...createUpdate({ store, scripts: [writer], byteIndex: 'bytes' }),
      ],
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    const before = hub.read().store as Model
    expect(await input.submit({ type: 'update/start' })).toMatchObject({ ok: true })
    expect((hub.read()[UPDATE_ID] as UpdatePart).fault?.message).toBe(
      `Entity ${E1} has the value "${H2}" for the field "picture" of "Image", and the byte index "bytes" has no bytes with that hash`,
    )
    expect(hub.read().store).toBe(before)
  })
})
