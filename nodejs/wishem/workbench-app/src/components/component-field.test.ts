import { describe, expect, it } from 'vitest'
import type { FieldDefinition, Model, ReferenceScope } from '@thrashplay/wishem-core'
import { componentFieldView, componentListView } from './component-field.js'

const SPRITE = 'ct_sprite'
const CAPTION = 'ct_caption'
const COUNTER = 'ct_counter'
const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const CAPTION_COMPONENT = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const COUNTER_COMPONENT = 'c_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const MISSING = 'c_00000000-0000-4000-8000-000000000000'

const sprite = {
  id: SPRITE,
  label: 'Sprite',
  fields: [{ id: 'fld_image', label: 'image', type: 'bytes', accept: ['image/*'] }],
}
const caption = { id: CAPTION, label: 'Caption', fields: [{ id: 'fld_cap', label: 'image', type: 'string' }] }
const counter = { id: COUNTER, label: 'Counter', fields: [{ id: 'fld_n', label: 'n', type: 'number' }] }

const product = {
  definitions: [sprite, caption, counter],
  assets: [
    { id: ASSET, enabled: true, components: [{ id: SPRITE_COMPONENT, type: SPRITE, enabled: true, fields: {} }] },
  ],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [
        { id: COUNTER_COMPONENT, type: COUNTER, enabled: true, fields: {} },
        { id: CAPTION_COMPONENT, type: CAPTION, enabled: true, fields: {} },
      ],
    },
  ],
} as unknown as Model
const workbench: Model = { definitions: [], assets: [], entities: [] }
const workbenchWithCounter = {
  definitions: [counter],
  assets: [],
  entities: [
    {
      id: 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b',
      enabled: true,
      components: [{ id: 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a', type: COUNTER, enabled: true, fields: {} }],
    },
  ],
} as unknown as Model

const target: FieldDefinition = {
  id: 'fld_target',
  label: 'target',
  type: 'component',
  requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
}
const anyTarget: FieldDefinition = { id: 'fld_any', label: 'any', type: 'component' }
const workbenchScope: ReferenceScope = [
  { store: 'store', model: workbench },
  { store: 'product', model: product },
]
const productScope: ReferenceScope = [{ store: 'product', model: product }]

describe('componentFieldView', () => {
  it('groups the options of a field of the workbench under Product, and shows no empty group', () => {
    const { groups } = componentFieldView(workbenchScope, target, undefined)
    expect(groups).toEqual([
      {
        label: 'Product',
        options: [{ id: SPRITE_COMPONENT, text: 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c' }],
      },
    ])
  })

  it('gives each group of a field of the workbench its label, in the order of the scope', () => {
    const scope: ReferenceScope = [
      { store: 'store', model: workbenchWithCounter },
      { store: 'product', model: product },
    ]
    const { groups } = componentFieldView(scope, anyTarget, undefined)
    expect(groups.map(({ label }) => label)).toEqual(['Workbench', 'Product'])
    expect(groups[0].options.map(({ text }) => text)).toEqual(['Counter · c_4d5e6f7a in Counter · e_5e6f7a8b'])
  })

  it('gives a field of the product one group with no label', () => {
    const { groups } = componentFieldView(productScope, target, undefined)
    expect(groups).toEqual([
      { options: [{ id: SPRITE_COMPONENT, text: 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c' }] },
    ])
    expect('label' in groups[0]).toBe(false)
  })

  it('names the entity of a component of an entity', () => {
    const { groups } = componentFieldView(productScope, anyTarget, undefined)
    expect(groups[0].options.map(({ text }) => text)).toEqual([
      'Counter · c_2b3c4d5e in Counter, Caption · e_99969ed3',
      'Caption · c_1a2b3c4d in Counter, Caption · e_99969ed3',
      'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c',
    ])
  })

  it('gives no state for no value', () => {
    expect(componentFieldView(workbenchScope, target, undefined).reference).toBeUndefined()
  })

  it('gives the option text and no problem for a valid value', () => {
    expect(componentFieldView(workbenchScope, target, SPRITE_COMPONENT).reference).toEqual({
      text: 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c',
    })
  })

  it('gives the option text and no problem for a field whose prop name is the item', () => {
    const room = { id: 'ct_room', label: 'Room', fields: [{ id: 'fld_tile', label: 'Tile size', type: 'number' }] }
    const roomComponent = 'c_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
    const model = {
      definitions: [room],
      assets: [],
      entities: [
        {
          id: ENTITY,
          enabled: true,
          components: [{ id: roomComponent, type: 'ct_room', enabled: true, fields: {} }],
        },
      ],
    } as unknown as Model
    const field: FieldDefinition = {
      id: 'fld_target',
      label: 'target',
      type: 'component',
      requires: [{ name: 'tileSize', type: 'number' }],
    }
    expect(componentFieldView([{ store: 'product', model }], field, roomComponent).reference).toEqual({
      text: 'Room · c_3c4d5e6f in Room · e_99969ed3',
    })
  })

  it('gives the short ID and the reason for a value with no target', () => {
    expect(componentFieldView(workbenchScope, target, MISSING).reference).toEqual({
      text: 'c_00000000',
      problem: `The reference is not valid: no component has the ID ${MISSING}. Select a different component.`,
    })
  })

  it('gives the option text and the reason for a target that does not meet the requirement', () => {
    expect(componentFieldView(workbenchScope, target, CAPTION_COMPONENT).reference).toEqual({
      text: 'Caption · c_1a2b3c4d in Counter, Caption · e_99969ed3',
      problem:
        'The reference is not valid: Caption · c_1a2b3c4d has no field "image" of the type "bytes" that accepts "image/*". Select a different component.',
    })
  })
})

describe('componentFieldView with names and asset files', () => {
  const files = { product: { [ASSET]: ['assets/hero.png'] } }
  const optionTexts = (view: ReturnType<typeof componentFieldView>) =>
    view.groups.flatMap((group) => group.options.map(({ text }) => text))

  it('gives the owner of an asset its text with the stem of its file', () => {
    const view = componentFieldView(productScope, target, SPRITE_COMPONENT, files)
    expect(optionTexts(view)).toEqual(['Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c'])
    expect(view.reference).toEqual({ text: 'Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c' })
  })

  it('reads the files of the store of the owner only', () => {
    const view = componentFieldView(workbenchScope, target, undefined, {
      store: { [ASSET]: ['assets/wrong.png'] },
      ...files,
    })
    expect(optionTexts(view)).toEqual(['Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c'])
    expect(optionTexts(componentFieldView(workbenchScope, target, undefined, { store: files.product }))).toEqual([
      'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c',
    ])
  })

  it('gives the owner of an entity its name', () => {
    const named = {
      definitions: [{ id: CAPTION, label: 'Caption', fields: [{ id: 'fld_cap', label: 'Name', type: 'string' }] }],
      assets: [],
      entities: [
        {
          id: ENTITY,
          enabled: true,
          components: [{ id: CAPTION_COMPONENT, type: CAPTION, enabled: true, fields: { fld_cap: 'First room' } }],
        },
      ],
    } as unknown as Model
    const view = componentFieldView([{ store: 'product', model: named }], anyTarget, undefined)
    expect(optionTexts(view)).toEqual(['Caption · c_1a2b3c4d in First room · e_99969ed3'])
  })

  it('numbers the owner of a component when two entities have no name', () => {
    const coin = { id: 'ct_coin', label: 'Coin', fields: [] }
    const part = (id: string) => ({ id, type: 'ct_coin', enabled: true, fields: {} })
    const coins = {
      definitions: [coin],
      assets: [],
      entities: [
        { id: 'e_11111111-aaaa', enabled: true, components: [part('c_1a000000-aaaa')] },
        { id: 'e_22222222-bbbb', enabled: true, components: [part('c_2b000000-bbbb')] },
      ],
    } as unknown as Model
    const view = componentFieldView([{ store: 'product', model: coins }], anyTarget, undefined)
    expect(optionTexts(view)).toEqual([
      'Coin · c_1a000000 in Coin · e_11111111',
      'Coin · c_2b000000 in Coin 2 · e_22222222',
    ])
  })
})

describe('componentListView', () => {
  const list: FieldDefinition = {
    id: 'fld_stages',
    label: 'stages',
    type: 'component-list',
    requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
  }

  it('gives an item with a target that meets the requirement the text of the select', () => {
    expect(componentListView(productScope, list, [SPRITE_COMPONENT])).toEqual([
      { id: SPRITE_COMPONENT, text: 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c' },
    ])
  })

  it('gives an item with a target that does not meet the requirement the same text', () => {
    expect(componentListView(productScope, list, [CAPTION_COMPONENT])).toEqual([
      { id: CAPTION_COMPONENT, text: 'Caption · c_1a2b3c4d in Counter, Caption · e_99969ed3' },
    ])
  })

  it('gives an item with no target no text', () => {
    expect(componentListView(productScope, list, [MISSING])).toStrictEqual([{ id: MISSING }])
  })

  it('keeps the order of the value', () => {
    const view = componentListView(productScope, list, [MISSING, CAPTION_COMPONENT, SPRITE_COMPONENT])
    expect(view.map((item) => item.id)).toEqual([MISSING, CAPTION_COMPONENT, SPRITE_COMPONENT])
  })

  it('gives no item for no value and for an empty list', () => {
    expect(componentListView(productScope, list, undefined)).toEqual([])
    expect(componentListView(productScope, list, [])).toEqual([])
  })

  it('names the file of an asset', () => {
    const files = { product: { [ASSET]: ['assets/hero.png'] } }
    expect(componentListView(productScope, list, [SPRITE_COMPONENT], files)[0]?.text).toBe(
      'Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c',
    )
  })
})
