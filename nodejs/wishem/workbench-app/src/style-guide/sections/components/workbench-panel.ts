import type { Model, ReferenceScope } from '@thrashplay/wishem-core'

export const GENERATOR_ENTITY = 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
const APP_BAR_ENTITY = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const GENERATOR_TYPE = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const APP_BAR_TYPE = 'ct_6a1c2d3e-4b5f-4c70-8d91-a2b3c4d5e6f7'
const TARGET_FIELD = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const TITLE_FIELD = 'fld_7b2d3e4f-5c6a-4d81-9e02-b3c4d5e6f708'
const SPRITE_TYPE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const IMAGE_FIELD = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'

/**
 * The workbench model of the panel: an app bar and a generator with a `component` field.
 */
export const workbenchModel: Model = {
  assets: [],
  definitions: [
    { id: APP_BAR_TYPE, label: 'AppBar', fields: [{ id: TITLE_FIELD, label: 'title', type: 'string' }] },
    {
      id: GENERATOR_TYPE,
      label: 'Generator',
      fields: [
        {
          id: TARGET_FIELD,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
  ],
  entities: [
    {
      id: APP_BAR_ENTITY,
      enabled: true,
      components: [
        {
          id: 'c_2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b',
          type: APP_BAR_TYPE,
          enabled: true,
          fields: { [TITLE_FIELD]: 'wishem' },
        },
      ],
    },
    {
      id: GENERATOR_ENTITY,
      enabled: true,
      components: [
        {
          id: 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a',
          type: GENERATOR_TYPE,
          enabled: true,
          fields: { [TARGET_FIELD]: SPRITE_COMPONENT },
        },
      ],
    },
  ],
}

/**
 * The product that the field `target` names: an asset with a `Sprite` component.
 */
const spriteProduct: Model = {
  assets: [
    {
      id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
      enabled: true,
      components: [{ id: SPRITE_COMPONENT, type: SPRITE_TYPE, enabled: true, fields: {} }],
    },
  ],
  definitions: [
    {
      id: SPRITE_TYPE,
      label: 'Sprite',
      fields: [{ id: IMAGE_FIELD, label: 'image', type: 'bytes', accept: ['image/*'] }],
    },
  ],
  entities: [],
}

export const workbenchScope: ReferenceScope = [
  { store: 'store', model: workbenchModel },
  { store: 'product', model: spriteProduct },
]
