import { createByteIndex, createStore, storeInputs, type ByteEntry, type Id, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, type Hub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it, vi } from 'vitest'
import type { UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, createUpdate } from './update.js'

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const LOOPER = 'ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const LOOP_IMAGE = 'fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a'
const SELF = 'fld_9e3f4a5b-6c7d-4e8f-8a9b-1c2d3e4f5a6b'
const IMAGE_ITEM = { name: 'image', type: 'bytes', accept: 'image/*' } as const

const ids = {
  g: ['e_11111111-1111-4111-8111-111111111111', 'c_11111111-1111-4111-8111-111111111111'],
  s: ['e_22222222-2222-4222-8222-222222222222', 'c_22222222-2222-4222-8222-222222222222'],
  g2: ['e_33333333-3333-4333-8333-333333333333', 'c_33333333-3333-4333-8333-333333333333'],
  l: ['e_44444444-4444-4444-8444-444444444444', 'c_44444444-4444-4444-8444-444444444444'],
} as const
type Key = keyof typeof ids

const entityOf = (key: Key, image: string | number | undefined) => {
  const [entity, component] = ids[key]
  const target = ids.s[1]
  const fields: Record<string, string | number> =
    key === 'g' || key === 'g2' ? { [TARGET]: target }
    : key === 'l' ? { [SELF]: component }
    : image === undefined ? {}
    : { [IMAGE]: image }
  const type =
    key === 'g' || key === 'g2' ? GENERATOR
    : key === 'l' ? LOOPER
    : SPRITE
  return { id: entity, enabled: true, components: [{ id: component, type, enabled: true, fields }] }
}

const TILE_ITEM = { name: 'tileSize', type: 'number' } as const

const model = (order: readonly Key[], image: string | undefined, tile?: number): Model => ({
  assets: [],
  definitions: [
    {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        { id: TARGET, label: 'target', type: 'component', requires: [tile === undefined ? IMAGE_ITEM : TILE_ITEM] },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
    {
      id: SPRITE,
      label: 'Sprite',
      fields: [
        tile === undefined ?
          { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }
        : { id: IMAGE, label: 'Tile size', type: 'number' },
      ],
    },
    {
      id: LOOPER,
      label: 'Looper',
      fields: [
        { id: LOOP_IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: SELF, label: 'self', type: 'component', requires: [IMAGE_ITEM] },
      ],
    },
  ],
  entities: order.map((key) => entityOf(key, tile ?? image)),
})

const generator = (handlers: LoadedScript['handlers'], name = 'Generator'): LoadedScript => ({
  name,
  code: '',
  componentType: GENERATOR,
  props: { target: TARGET, prompt: PROMPT },
  handlers,
})
const sprite = (handlers: LoadedScript['handlers']): LoadedScript => ({
  name: 'Sprite',
  code: '',
  componentType: SPRITE,
  props: { image: IMAGE },
  handlers,
})
const looper = (handlers: LoadedScript['handlers']): LoadedScript => ({
  name: 'Looper',
  code: '',
  componentType: LOOPER,
  props: { image: LOOP_IMAGE, self: SELF },
  handlers,
})

const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}

interface Options {
  order?: readonly Key[]
  image?: string | undefined
  tile?: number
}

const setup = (scripts: LoadedScript[], options: Options = {}) => {
  const store = createStore({
    model: model(options.order ?? ['g', 's'], 'image' in options ? options.image : H1, options.tile),
    byteIndex: 'bytes',
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    ...createUpdate({ store, scripts, byteIndex: 'bytes' }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const field = (key: Key, id: Id) =>
    (hub.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === ids[key][1])?.fields[id]
  return { hub, input, field }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart

describe('a read through a reference', () => {
  it('gives the props of a target whose label has a space by the prop name', async () => {
    const { input, field } = setup(
      [generator({ start: (_props, { ref }) => ({ prompt: JSON.stringify(ref('target')?.tileSize) }) })],
      { tile: 32 },
    )
    await input.submit({ type: 'update/start' })
    expect(field('g', PROMPT)).toBe('32')
  })

  it('gives the props of the target to the handler', async () => {
    const { input, field } = setup([generator({ start: (_props, { ref }) => ({ prompt: ref('target')?.image }) })])
    await input.submit({ type: 'update/start' })
    expect(field('g', PROMPT)).toBe(H1)
  })

  it('gives the writes of the earlier handlers of the same input', async () => {
    const { input, field } = setup(
      [
        generator({
          start: (_props, { ref, self }) =>
            self.component === ids.g[1] ? { through: { target: { image: H2 } } } : { prompt: ref('target')?.image },
        }),
      ],
      { order: ['g', 's', 'g2'] },
    )
    await input.submit({ type: 'update/start' })
    expect(field('s', IMAGE)).toBe(H2)
    expect(field('g2', PROMPT)).toBe(H2)
  })
})

describe('a write through a reference', () => {
  it('applies the own props and then the write of through, with no key store', async () => {
    const { hub, input, field } = setup([
      generator({ start: () => ({ prompt: 'a', through: { target: { image: H2 } } }) }),
    ])
    expect(await input.submit({ type: 'update/start' })).toMatchObject({ ok: true })
    expect(field('g', PROMPT)).toBe('a')
    expect(field('s', IMAGE)).toBe(H2)
    expect(update(hub).writes).toEqual([
      { type: 'set-field', payload: { component: ids.g[1], field: PROMPT, value: 'a' }, script: 'Generator' },
      { type: 'set-field', payload: { component: ids.s[1], field: IMAGE, value: H2 }, script: 'Generator' },
    ])
    expect(update(hub).writes[1]).not.toHaveProperty('store')
  })

  it('gives the value of the last of two writes of one result', async () => {
    const { hub, input, field } = setup([looper({ start: () => ({ image: H1, through: { self: { image: H2 } } }) })], {
      order: ['l'],
    })
    await input.submit({ type: 'update/start' })
    expect(field('l', LOOP_IMAGE)).toBe(H2)
    expect(update(hub).writes).toHaveLength(2)
  })
})

describe('a write through a reference after an own write', () => {
  it('writes through the reference that the own write sets', async () => {
    const { input, field } = setup([looper({ start: () => ({ self: ids.s[1], through: { self: { image: H2 } } }) })], {
      order: ['l', 's'],
    })
    await input.submit({ type: 'update/start' })
    expect(field('s', IMAGE)).toBe(H2)
    expect(field('l', LOOP_IMAGE)).toBeUndefined()
  })

  it('gives no write for the value that the own write set', async () => {
    const { hub, input } = setup([looper({ start: () => ({ image: H1, through: { self: { image: H1 } } }) })], {
      order: ['l'],
    })
    await input.submit({ type: 'update/start' })
    expect(update(hub).writes).toHaveLength(1)
  })
})

describe('the values of an own write', () => {
  const HOLDER = 'ct_6d7e8f9a-0b1c-4d2e-8f3a-4b5c6d7e8f9a'
  const FLAG = 'fld_0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d'
  const ITEMS = 'fld_1b2c3d4e-5f6a-4b7c-8d8e-9f0a1b2c3d4e'
  const holder = (handler: NonNullable<LoadedScript['handlers']['start']>): LoadedScript => ({
    name: 'Holder',
    code: '',
    componentType: HOLDER,
    props: { flag: FLAG, items: ITEMS },
    handlers: { start: handler },
  })
  const run = async (handler: NonNullable<LoadedScript['handlers']['start']>) => {
    const entity = {
      id: ids.l[0],
      enabled: true,
      components: [{ id: ids.l[1], type: HOLDER, enabled: true, fields: {} }],
    }
    const store = createStore({
      model: {
        assets: [],
        definitions: [
          {
            id: HOLDER,
            label: 'Holder',
            fields: [
              { id: FLAG, label: 'flag', type: 'boolean' },
              { id: ITEMS, label: 'items', type: 'reference-list' },
            ],
          },
        ],
        entities: [entity],
      },
    })
    const hub = createHub({ subsystems: createUpdate({ store, scripts: [holder(handler)] }), checkpointInterval: 1000 })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'update/start' })
    return hub
  }
  const fieldsOf = (hub: Hub) => (hub.read().store as Model).entities[0]?.components[0]?.fields

  it('writes a boolean and a list', async () => {
    const hub = await run(() => ({ flag: true, items: [ids.l[0]] }))
    expect(update(hub).fault).toBeNull()
    expect(fieldsOf(hub)).toEqual({ [FLAG]: true, [ITEMS]: [ids.l[0]] })
  })

  it('is a fault for a value that is not a prop value', async () => {
    const hub = await run(() => ({ flag: { a: 1 } as unknown as boolean }))
    expect(update(hub).fault).toMatchObject({ message: 'The value of the prop "flag" is not a prop value.' })
  })
})

describe('the order of the writes', () => {
  const writers = [
    generator({ 'time/advance': () => ({ through: { target: { image: H1 } } }) }),
    sprite({ 'time/advance': () => ({ image: H2 }) }),
  ]

  it('gives the own handler of the target the last write when its entity comes later', async () => {
    const { input, field } = setup(writers, { order: ['g', 's'], image: undefined })
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(field('s', IMAGE)).toBe(H2)
  })

  it('gives the write through the reference the last write when its entity comes later', async () => {
    const { input, field } = setup(writers, { order: ['s', 'g'], image: undefined })
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(field('s', IMAGE)).toBe(H1)
  })
})

describe('the event changed', () => {
  it('does not run the handler of changed of the target for a write through a reference', async () => {
    const changed = vi.fn()
    const { input, field } = setup(
      [
        generator({
          changed: (_props, { event }) =>
            event.type === 'changed' && event.props.includes('prompt') ?
              { through: { target: { image: H2 } } }
            : undefined,
        }),
        sprite({ changed }),
      ],
      { order: ['g', 's'] },
    )
    await input.submit({ type: 'update/start' })
    await input.submit(storeInputs('store').setField({ component: ids.g[1], field: PROMPT, value: 'x' }))
    expect(field('s', IMAGE)).toBe(H2)
    expect(changed).not.toHaveBeenCalled()
  })
})

describe('a write through a reference that is not valid', () => {
  const clearTarget = storeInputs('store').clearField({ component: ids.g[1], field: TARGET })

  it('is a fault with reference, pauses the time, and keeps each write of the input', async () => {
    const { hub, input, field } = setup([
      generator({ 'time/advance': () => ({ prompt: 'x', through: { target: { image: H2 } } }) }),
    ])
    attachScripts(hub)
    await input.submit(timeInputs.setRunning(true))
    await input.submit(clearTarget)
    await input.submit(timeInputs.advance(50))
    await flush()
    expect(update(hub).fault).toEqual({
      script: 'Generator',
      event: 'time/advance',
      entity: ids.g[0],
      component: ids.g[1],
      message: 'The reference "target" is not valid: the field has no value.',
      reference: 'target',
      seq: expect.any(Number) as number,
    })
    expect(update(hub).writes).toEqual([])
    expect(field('g', PROMPT)).toBeUndefined()
    expect(field('s', IMAGE)).toBe(H1)
    expect((hub.read()[TIME_ID] as TimePart).running).toBe(false)
  })

  it('has no key reference for a fault of another cause', async () => {
    const { hub, input } = setup([
      generator({
        start: () => {
          throw new Error('boom')
        },
      }),
    ])
    await input.submit({ type: 'update/start' })
    expect(update(hub).fault).toMatchObject({ message: 'boom' })
    expect(update(hub).fault).not.toHaveProperty('reference')
  })

  it('is a fault for a through that is undefined', async () => {
    const { hub, input } = setup([generator({ start: () => ({ through: undefined }) })])
    await input.submit({ type: 'update/start' })
    expect(update(hub).fault).toMatchObject({ message: 'The value of "through" is not an object.' })
  })

  it('is a fault for a key that is not a component field', async () => {
    const { hub, input } = setup([generator({ start: () => ({ through: { prompt: { image: H2 } } }) })])
    await input.submit({ type: 'update/start' })
    expect(update(hub).fault).toMatchObject({ message: 'The prop "prompt" is not a field of the type "component".' })
    expect(update(hub).fault).not.toHaveProperty('reference')
  })
})
