import type { Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { createLookups } from './lookups.js'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const PLAIN = 'ct_00000000-0000-4000-8000-000000000009'
const COUNT = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const SHADE = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const E1 = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const E2 = 'e_00000000-0000-4000-8000-000000000002'
const E3 = 'e_00000000-0000-4000-8000-000000000003'
const C_COUNT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'

const model: Model = {
  assets: [],
  definitions: [
    { id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] },
    { id: COLOR, label: 'Color', fields: [{ id: SHADE, label: 'shade', type: 'string' }] },
    { id: PLAIN, label: 'Plain', fields: [] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: C_COUNT, type: COUNTER, enabled: true, fields: { [COUNT]: 4 } },
        { id: 'c_a', type: COLOR, enabled: true, fields: { [SHADE]: '#111111' } },
        { id: 'c_b', type: COLOR, enabled: false, fields: {} },
      ],
    },
    { id: E2, enabled: false, components: [{ id: 'c_d', type: COUNTER, enabled: true, fields: { [COUNT]: 9 } }] },
    { id: E3, enabled: true, components: [{ id: 'c_p', type: PLAIN, enabled: true, fields: {} }] },
  ],
}

const maps: Record<string, Record<string, string>> = {
  [COUNTER]: { count: COUNT },
  [COLOR]: { shade: SHADE },
}
const lookups = createLookups(model, (type) => maps[type])

describe('createLookups', () => {
  it('gives a component with its props through the prop map', () => {
    expect(lookups.component(C_COUNT)).toEqual({
      id: C_COUNT,
      entity: E1,
      componentType: COUNTER,
      enabled: true,
      props: { count: 4 },
    })
  })

  it('gives undefined for a prop whose field has no value', () => {
    const props = lookups.component('c_b')?.props
    expect(props).toEqual({ shade: undefined })
    expect(props && 'shade' in props).toBe(true)
  })

  it('gives props: undefined for a component type with no script', () => {
    const component = lookups.component('c_p')
    expect(component).toBeDefined()
    expect(component?.props).toBeUndefined()
  })

  it('gives the components of one type in order', () => {
    expect(lookups.components(E1, COLOR).map((component) => component.id)).toEqual(['c_a', 'c_b'])
  })

  it('gives an empty list for an entity that does not exist, and for a type the entity does not have', () => {
    expect(lookups.components('e_missing', COLOR)).toEqual([])
    expect(lookups.components(E1, PLAIN)).toEqual([])
  })

  it('gives the entities with a component type in the model order', () => {
    const entities = lookups.entitiesWith(COUNTER)
    expect(entities.map((entity) => entity.id)).toEqual([E1, E2])
    expect(entities[0]).toEqual({
      id: E1,
      enabled: true,
      components: [lookups.component(C_COUNT), lookups.component('c_a'), lookups.component('c_b')],
    })
  })

  it('gives an entity with the list of all its components', () => {
    expect(lookups.entity(E1)?.components.map((component) => component.id)).toEqual([C_COUNT, 'c_a', 'c_b'])
  })

  it('gives undefined for an ID that does not exist', () => {
    expect(lookups.entity('e_00000000-0000-4000-8000-000000000000')).toBeUndefined()
    expect(lookups.component('c_none')).toBeUndefined()
  })

  it('still gives a disabled entity and a disabled component', () => {
    expect(lookups.entity(E2)?.enabled).toBe(false)
    expect(lookups.component('c_d')).toMatchObject({ enabled: true, entity: E2, props: { count: 9 } })
    expect(lookups.component('c_b')?.enabled).toBe(false)
  })

  it('gives no entity for a type that no entity has', () => {
    expect(lookups.entitiesWith('ct_none')).toEqual([])
  })

  it('freezes each result', () => {
    const component = lookups.component(C_COUNT)
    const entity = lookups.entity(E1)
    expect(Object.isFrozen(component)).toBe(true)
    expect(Object.isFrozen(component?.props)).toBe(true)
    expect(Object.isFrozen(entity)).toBe(true)
    expect(Object.isFrozen(entity?.components)).toBe(true)
    expect(Object.isFrozen(lookups.components(E1, COLOR))).toBe(true)
    expect(Object.isFrozen(lookups.entitiesWith(COUNTER))).toBe(true)
  })

  it('gives the same object for the same component and the same entity', () => {
    expect(lookups.component(C_COUNT)).toBe(lookups.component(C_COUNT))
    expect(lookups.entity(E1)).toBe(lookups.entity(E1))
    expect(lookups.entity(E1)?.components[0]).toBe(lookups.component(C_COUNT))
  })

  it('does not change the model when it freezes a result', () => {
    expect(Object.isFrozen(model.entities[0])).toBe(false)
    expect(Object.isFrozen(model.entities[0].components)).toBe(false)
  })

  it('freezes a copy of a reference list', () => {
    const list = ['e_x', 'e_y']
    const refs: Model = {
      assets: [],
      definitions: [{ id: COLOR, label: 'Color', fields: [{ id: SHADE, label: 'shade', type: 'reference-list' }] }],
      entities: [
        { id: E1, enabled: true, components: [{ id: 'c_r', type: COLOR, enabled: true, fields: { [SHADE]: list } }] },
      ],
    }
    const value = createLookups(refs, () => ({ shade: SHADE })).component('c_r')?.props?.shade
    expect(value).toEqual(['e_x', 'e_y'])
    expect(Object.isFrozen(value)).toBe(true)
    expect(Object.isFrozen(list)).toBe(false)
  })

  describe('bytes', () => {
    const HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
    const OTHER_HASH = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
    const index = { [HASH]: { mediaType: 'image/png', size: 75, width: 2, height: 2 } }

    it('gives the entry of a hash, frozen', () => {
      const entry = createLookups(model, (type) => maps[type], index).bytes(HASH)
      expect(entry).toEqual({ mediaType: 'image/png', size: 75, width: 2, height: 2 })
      expect(Object.isFrozen(entry)).toBe(true)
    })

    it('gives an entry that is already frozen as the same object', () => {
      const frozen = Object.freeze({ mediaType: 'image/png', size: 75 })
      expect(createLookups(model, (type) => maps[type], { [HASH]: frozen }).bytes(HASH)).toBe(frozen)
    })

    it.each(['constructor', 'toString', '__proto__'])('gives no value for the name %s of Object.prototype', (name) => {
      expect(createLookups(model, (type) => maps[type], index).bytes(name)).toBeUndefined()
    })

    it('gives no value for a hash with no entry', () => {
      expect(createLookups(model, (type) => maps[type], index).bytes(OTHER_HASH)).toBeUndefined()
    })

    it('gives no value when there is no byte index', () => {
      expect(lookups.bytes(HASH)).toBeUndefined()
    })
  })
})

describe('createLookups with an image-list prop', () => {
  const STEP = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const IMAGES = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
  const items = [
    { image: H1, notes: { a: 1 } },
    { image: H2, candidate: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f', notes: {} },
  ]
  const stepModel = (value: unknown): Model =>
    ({
      assets: [],
      definitions: [{ id: STEP, label: 'Step', fields: [{ id: IMAGES, label: 'images', type: 'image-list' }] }],
      entities: [
        {
          id: E1,
          enabled: true,
          components: [
            { id: 'c_s', type: STEP, enabled: true, fields: value === undefined ? {} : { [IMAGES]: value } },
          ],
        },
      ],
    }) as Model
  const propsOf = (value: unknown) =>
    createLookups(stepModel(value), () => ({ images: IMAGES })).component('c_s')?.props?.images as
      readonly { image: string; notes: Record<string, unknown> }[] | undefined

  it('gives the items in order, as a frozen list of frozen items with frozen notes', () => {
    const list = propsOf(items)
    expect(list).toEqual(items)
    expect(Object.isFrozen(list)).toBe(true)
    expect(list?.every((item) => Object.isFrozen(item) && Object.isFrozen(item.notes))).toBe(true)
  })

  it('gives copies, and leaves the items of the model unfrozen', () => {
    const list = propsOf(items)
    expect(list).not.toBe(items)
    expect(list?.[0]).not.toBe(items[0])
    expect(Object.isFrozen(items[0])).toBe(false)
    expect(Object.isFrozen(items[0]?.notes)).toBe(false)
  })

  it('throws on an assignment to the notes of an item in strict mode', () => {
    const list = propsOf(items)
    expect(() => {
      'use strict'
      ;(list?.[0]?.notes as Record<string, number>).x = 1
    }).toThrow(TypeError)
  })

  it('gives an empty list as an empty frozen list, and a missing value as undefined', () => {
    expect(propsOf([])).toEqual([])
    expect(Object.isFrozen(propsOf([]))).toBe(true)
    expect(propsOf(undefined)).toBeUndefined()
  })
})

describe('assetComponent', () => {
  const IMAGE = 'ct_7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d'
  const BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
  const PROMPT = 'fld_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const PROMPT_2 = 'fld_3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f'
  const TAGS = 'fld_4d5e6f7a-8b9c-4d0e-8f2a-3b4c5d6e7f8a'
  const A = 'a_11111111-1111-4111-8111-111111111111'
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

  const imageModel = (
    fields: Record<string, unknown>,
    { enabled = true, componentEnabled = true, type = IMAGE } = {},
  ): Model =>
    ({
      definitions: [
        {
          id: IMAGE,
          label: 'Image',
          fields: [
            { id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] },
            { id: PROMPT, label: 'prompt', type: 'string' },
            { id: PROMPT_2, label: 'prompt', type: 'string' },
            { id: TAGS, label: 'tags', type: 'reference-list' },
          ],
        },
      ],
      entities: [],
      assets: [{ id: A, enabled, components: [{ id: 'c_i', type, enabled: componentEnabled, fields }] }],
    }) as Model
  const read = (model: Model, asset = A) => createLookups(model, () => undefined).assetComponent(asset, IMAGE)

  it('gives the component with its fields by label, frozen', () => {
    const result = read(imageModel({ [BYTES]: H1, [PROMPT]: 'a small red fox' }))
    expect(result).toEqual({
      id: 'c_i',
      asset: A,
      componentType: IMAGE,
      fields: { bytes: H1, prompt: 'a small red fox' },
    })
    expect(Object.isFrozen(result)).toBe(true)
    expect(Object.isFrozen(result?.fields)).toBe(true)
  })

  it('freezes a copy of a list value', () => {
    const tags = ['e_x']
    const value = read(imageModel({ [TAGS]: tags }))?.fields.tags
    expect(value).toEqual(['e_x'])
    expect(Object.isFrozen(value)).toBe(true)
    expect(Object.isFrozen(tags)).toBe(false)
  })

  it('gives no key for a field with no value', () => {
    expect(Object.keys(read(imageModel({ [BYTES]: H1 }))?.fields ?? {})).toEqual(['bytes'])
  })

  it('gives the value of the first of two fields with one label', () => {
    expect(read(imageModel({ [PROMPT]: 'first', [PROMPT_2]: 'second' }))?.fields).toEqual({ prompt: 'first' })
    expect(read(imageModel({ [PROMPT_2]: 'second' }))?.fields).toEqual({})
  })

  it('gives the first enabled component of the type', () => {
    const model = imageModel({})
    const components = [
      { id: 'c_off', type: IMAGE, enabled: false, fields: {} },
      { id: 'c_on', type: IMAGE, enabled: true, fields: {} },
      { id: 'c_late', type: IMAGE, enabled: true, fields: {} },
    ]
    expect(read({ ...model, assets: [{ id: A, enabled: true, components }] })?.id).toBe('c_on')
  })

  it.each([
    ['the ID of no asset', imageModel({}), 'a_none'],
    ['a disabled asset', imageModel({}, { enabled: false }), A],
    ['an asset whose component of the type is disabled', imageModel({}, { componentEnabled: false }), A],
    ['an asset with no component of the type', imageModel({}, { type: PLAIN }), A],
    ['an asset of a different model', model, A],
    ['a model with no assets key', { definitions: [], entities: [] } as unknown as Model, A],
  ])('gives no value for %s', (_name, source, asset) => {
    expect(read(source, asset)).toBeUndefined()
  })
})
