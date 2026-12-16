import { describe, expect, it } from 'vitest'
import {
  checkComponentReference,
  componentTargets,
  describeRequirementItem,
  findComponent,
  indexComponents,
  isFieldRequirementList,
  meetsRequirement,
} from './references.js'
import type { ReferenceScope } from './references.js'
import type { Component, ComponentOwner, ComponentTypeDefinition, FieldDefinition, Model } from './model.js'

const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const CAPTION = 'ct_9e3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c'
const IMAGE_FIELD = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const CAPTION_IMAGE_FIELD = 'fld_0f4b5c6d-7e8f-4a9b-8c0d-2e3f4a5b6c7d'
const TARGET_FIELD = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const CAPTION_COMPONENT = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const MISSING = 'c_00000000-0000-4000-8000-000000000000'

const sprite: ComponentTypeDefinition = {
  id: SPRITE,
  label: 'Sprite',
  fields: [{ id: IMAGE_FIELD, label: 'image', type: 'bytes', accept: ['image/*'] }],
}
const caption: ComponentTypeDefinition = {
  id: CAPTION,
  label: 'Caption',
  fields: [{ id: CAPTION_IMAGE_FIELD, label: 'image', type: 'string' }],
}

const component = (id: string, type: string): Component => ({ id, type, enabled: true, fields: {} })
const owner = (id: string, components: Component[], enabled = true): ComponentOwner => ({ id, enabled, components })

const product: Model = {
  definitions: [sprite, caption],
  entities: [owner(ENTITY, [component(CAPTION_COMPONENT, CAPTION)])],
  assets: [owner(ASSET, [component(SPRITE_COMPONENT, SPRITE)])],
}
const store: Model = { definitions: [], entities: [], assets: [] }

const scope: ReferenceScope = [
  { store: 'store', model: store },
  { store: 'product', model: product },
]

const field = (requires?: FieldDefinition['requires']): FieldDefinition => ({
  id: TARGET_FIELD,
  label: 'target',
  type: 'component',
  ...(requires === undefined ? {} : { requires }),
})

const IMAGE_BYTES = { name: 'image', type: 'bytes', accept: 'image/*' } as const

describe('isFieldRequirementList', () => {
  it('is true for a list, also an empty list', () => {
    expect(isFieldRequirementList([])).toBe(true)
    expect(isFieldRequirementList([{ name: 'image', type: 'bytes', accept: 'image/*' }])).toBe(true)
  })

  it('is false for an ID and for no value', () => {
    expect(isFieldRequirementList('ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34')).toBe(false)
    expect(isFieldRequirementList(undefined)).toBe(false)
  })
})

describe('describeRequirementItem', () => {
  it('names and types an item with no accept', () => {
    expect(describeRequirementItem({ name: 'image', type: 'bytes' })).toBe('"image" of the type "bytes"')
  })

  it('adds the media type of an item with accept', () => {
    expect(describeRequirementItem(IMAGE_BYTES)).toBe('"image" of the type "bytes" that accepts "image/*"')
  })
})

describe('meetsRequirement', () => {
  it('maps each name to the field ID', () => {
    expect(meetsRequirement(sprite, [IMAGE_BYTES])).toEqual({ ok: true, props: { image: IMAGE_FIELD } })
  })

  it('meets an empty requirement', () => {
    expect(meetsRequirement(caption, [])).toEqual({ ok: true, props: {} })
  })

  it('gives the first item that the definition does not meet', () => {
    const result = meetsRequirement(sprite, [
      IMAGE_BYTES,
      { name: 'sound', type: 'bytes' },
      { name: 'x', type: 'string' },
    ])
    expect(result).toEqual({ ok: false, unmet: { name: 'sound', type: 'bytes' } })
  })

  it('does not meet a field with a different label', () => {
    const renamed = { ...sprite, fields: [{ ...sprite.fields[0], label: 'picture' }] }
    expect(meetsRequirement(renamed, [IMAGE_BYTES])).toEqual({ ok: false, unmet: IMAGE_BYTES })
  })

  it('does not meet a field of a different type', () => {
    expect(meetsRequirement(caption, [{ name: 'image', type: 'bytes' }])).toEqual({
      ok: false,
      unmet: { name: 'image', type: 'bytes' },
    })
  })

  describe('a list of images and one image', () => {
    const framesOf = (type: 'bytes' | 'image-list'): ComponentTypeDefinition => ({
      id: SPRITE,
      label: 'Frames',
      fields: [
        type === 'bytes' ?
          { id: IMAGE_FIELD, label: 'images', type, accept: ['image/*'] }
        : { id: IMAGE_FIELD, label: 'images', type },
      ],
    })
    const LIST_ITEM = { name: 'images', type: 'image-list' } as const

    it('meets an item of a list with a field of a list', () => {
      expect(meetsRequirement(framesOf('image-list'), [LIST_ITEM])).toEqual({
        ok: true,
        props: { images: IMAGE_FIELD },
      })
    })

    it('does not meet an item of a list with a field of one image', () => {
      expect(meetsRequirement(framesOf('bytes'), [LIST_ITEM])).toEqual({ ok: false, unmet: LIST_ITEM })
    })

    it('does not meet an item of one image with a field of a list', () => {
      const item = { name: 'images', type: 'bytes', accept: 'image/*' } as const
      expect(meetsRequirement(framesOf('image-list'), [item])).toEqual({ ok: false, unmet: item })
      expect(meetsRequirement(framesOf('image-list'), [{ name: 'images', type: 'bytes' }])).toEqual({
        ok: false,
        unmet: { name: 'images', type: 'bytes' },
      })
    })

    it('names an item of a list with no media type', () => {
      expect(describeRequirementItem(LIST_ITEM)).toBe('"images" of the type "image-list"')
    })
  })

  it('meets a label in a different case by its prop name', () => {
    const upper = { ...sprite, fields: [{ ...sprite.fields[0], label: 'Image' }] }
    expect(meetsRequirement(upper, [IMAGE_BYTES])).toEqual({ ok: true, props: { image: IMAGE_FIELD } })
  })

  it('does not meet a name that is not the prop name of the label', () => {
    const item = { name: 'Image', type: 'bytes' } as const
    expect(meetsRequirement(sprite, [item])).toEqual({ ok: false, unmet: item })
  })

  describe('a label with a space', () => {
    const TILE_FIELD = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const OTHER_FIELD = 'fld_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const TILE_ITEM = { name: 'tileSize', type: 'number' } as const
    const tiles = (fields: FieldDefinition[]): ComponentTypeDefinition => ({ id: SPRITE, label: 'Room', fields })

    it('maps the prop name to the ID of the field', () => {
      const room = tiles([{ id: TILE_FIELD, label: 'Tile size', type: 'number' }])
      expect(meetsRequirement(room, [TILE_ITEM])).toEqual({ ok: true, props: { tileSize: TILE_FIELD } })
    })

    it('matches an equal label before a prop name', () => {
      const room = tiles([
        { id: OTHER_FIELD, label: 'Tile size', type: 'string' },
        { id: TILE_FIELD, label: 'tileSize', type: 'number' },
      ])
      expect(meetsRequirement(room, [TILE_ITEM])).toEqual({ ok: true, props: { tileSize: TILE_FIELD } })
    })

    it('matches the first field of two with one prop name', () => {
      const room = tiles([
        { id: OTHER_FIELD, label: 'Tile size', type: 'string' },
        { id: TILE_FIELD, label: 'tile-size', type: 'number' },
      ])
      expect(meetsRequirement(room, [TILE_ITEM])).toEqual({ ok: false, unmet: TILE_ITEM })
    })
  })

  it('counts the first field when two fields have one label', () => {
    const two: ComponentTypeDefinition = {
      id: SPRITE,
      label: 'Two',
      fields: [
        { id: 'fld_aaaaaaaa-5b6c-4d7e-9f8a-0b1c2d3e4f5a', label: 'image', type: 'string' },
        { id: 'fld_bbbbbbbb-5b6c-4d7e-9f8a-0b1c2d3e4f5a', label: 'image', type: 'bytes', accept: ['*/*'] },
      ],
    }
    expect(meetsRequirement(two, [{ name: 'image', type: 'bytes' }])).toEqual({
      ok: false,
      unmet: { name: 'image', type: 'bytes' },
    })
    expect(meetsRequirement(two, [{ name: 'image', type: 'string' }])).toEqual({
      ok: true,
      props: { image: 'fld_aaaaaaaa-5b6c-4d7e-9f8a-0b1c2d3e4f5a' },
    })
  })

  it('does not meet an item with accept when the field accepts less', () => {
    const png = { ...sprite, fields: [{ ...sprite.fields[0], accept: ['image/png'] }] }
    expect(meetsRequirement(png, [IMAGE_BYTES])).toEqual({ ok: false, unmet: IMAGE_BYTES })
  })

  it('meets an item with accept when the field accepts more', () => {
    const any = { ...sprite, fields: [{ ...sprite.fields[0], accept: ['*/*'] }] }
    expect(meetsRequirement(any, [IMAGE_BYTES])).toEqual({ ok: true, props: { image: IMAGE_FIELD } })
  })

  it('does not meet an item with accept when the field has no accept', () => {
    const open = { ...sprite, fields: [{ id: IMAGE_FIELD, label: 'image', type: 'bytes' as const }] }
    expect(meetsRequirement(open, [IMAGE_BYTES])).toEqual({ ok: false, unmet: IMAGE_BYTES })
  })

  it('meets an item of the type bytes with no accept', () => {
    expect(meetsRequirement(sprite, [{ name: 'image', type: 'bytes' }])).toEqual({
      ok: true,
      props: { image: IMAGE_FIELD },
    })
  })
})

describe('findComponent', () => {
  it('finds a component of an asset in the second model', () => {
    const target = findComponent(scope, SPRITE_COMPONENT)
    expect(target?.store).toBe('product')
    expect(target?.ownerKind).toBe('asset')
    expect(target?.owner.id).toBe(ASSET)
    expect(target?.component.id).toBe(SPRITE_COMPONENT)
    expect(target?.definition.id).toBe(SPRITE)
  })

  it('finds a component of an entity', () => {
    const target = findComponent(scope, CAPTION_COMPONENT)
    expect(target?.ownerKind).toBe('entity')
    expect(target?.owner.id).toBe(ENTITY)
    expect(target?.definition.id).toBe(CAPTION)
  })

  it('gives nothing for an ID that no model has', () => {
    expect(findComponent(scope, MISSING)).toBeUndefined()
  })

  it('gives nothing for the ID of an entity or an asset', () => {
    expect(findComponent(scope, ENTITY)).toBeUndefined()
    expect(findComponent(scope, ASSET)).toBeUndefined()
  })

  it('finds the component in the own model first', () => {
    const own: Model = {
      definitions: [caption],
      entities: [owner('e_11111111-f499-4dbb-bf6d-958db4542884', [component(SPRITE_COMPONENT, CAPTION)])],
      assets: [],
    }
    const target = findComponent([{ store: 'store', model: own }, ...scope.slice(1)], SPRITE_COMPONENT)
    expect(target?.store).toBe('store')
    expect(target?.definition.id).toBe(CAPTION)
  })
})

describe('checkComponentReference', () => {
  it('gives the target and the props of a valid reference', () => {
    const result = checkComponentReference(scope, field([IMAGE_BYTES]), SPRITE_COMPONENT)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.target.store).toBe('product')
      expect(result.props).toEqual({ image: IMAGE_FIELD })
    }
  })

  it('gives the reason no-target for an ID with no component', () => {
    expect(checkComponentReference(scope, field([IMAGE_BYTES]), MISSING)).toEqual({ ok: false, reason: 'no-target' })
  })

  it('gives the reason requirement with the target and the first unmet item', () => {
    const result = checkComponentReference(scope, field([IMAGE_BYTES]), CAPTION_COMPONENT)
    expect(result.ok).toBe(false)
    if (!result.ok && result.reason === 'requirement') {
      expect(result.unmet).toEqual(IMAGE_BYTES)
      expect(result.target.component.id).toBe(CAPTION_COMPONENT)
    } else {
      expect.unreachable('the reason is requirement')
    }
  })

  it('gives the first item that the target does not meet, not the first item', () => {
    const requires = [
      { name: 'image', type: 'string' },
      { name: 'sound', type: 'bytes' },
    ] as const
    const result = checkComponentReference(scope, field([...requires]), CAPTION_COMPONENT)
    expect(result).toMatchObject({ ok: false, reason: 'requirement', unmet: { name: 'sound', type: 'bytes' } })
  })

  it('treats no requires as the empty requirement', () => {
    const result = checkComponentReference(scope, field(), CAPTION_COMPONENT)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.props).toEqual({})
    }
  })

  it('does not read the flag enabled', () => {
    const disabled: Model = {
      ...product,
      assets: [owner(ASSET, [{ ...component(SPRITE_COMPONENT, SPRITE), enabled: false }], false)],
    }
    const result = checkComponentReference(
      [{ store: 'product', model: disabled }],
      field([IMAGE_BYTES]),
      SPRITE_COMPONENT,
    )
    expect(result.ok).toBe(true)
  })
})

describe('componentTargets', () => {
  it('gives the components that meet the requirement', () => {
    const targets = componentTargets(scope, field([{ name: 'image', type: 'bytes' }]))
    expect(targets.map((target) => target.component.id)).toEqual([SPRITE_COMPONENT])
  })

  it('gives each component for an empty requirement, in the order of entities and assets', () => {
    const targets = componentTargets(scope, field([]))
    expect(targets.map((target) => target.component.id)).toEqual([CAPTION_COMPONENT, SPRITE_COMPONENT])
  })

  it('gives the components of the first model first', () => {
    const own: Model = {
      definitions: [sprite],
      entities: [
        owner('e_11111111-f499-4dbb-bf6d-958db4542884', [component('c_22222222-5f4e-4d3c-8b2a-1f0e9d8c7b6a', SPRITE)]),
      ],
      assets: [],
    }
    const targets = componentTargets([{ store: 'store', model: own }, ...scope.slice(1)], field([IMAGE_BYTES]))
    expect(targets.map((target) => [target.store, target.component.id])).toEqual([
      ['store', 'c_22222222-5f4e-4d3c-8b2a-1f0e9d8c7b6a'],
      ['product', SPRITE_COMPONENT],
    ])
  })
})

describe('indexComponents', () => {
  it('maps each component ID to the same target as findComponent', () => {
    const index = indexComponents(scope)
    expect(index.get(SPRITE_COMPONENT)).toEqual(findComponent(scope, SPRITE_COMPONENT))
    expect(index.get(CAPTION_COMPONENT)).toEqual(findComponent(scope, CAPTION_COMPONENT))
    expect(index.get(MISSING)).toBeUndefined()
  })

  it('keeps the first component for an ID in two models', () => {
    const own: Model = {
      definitions: [caption],
      entities: [owner(ENTITY, [component(SPRITE_COMPONENT, CAPTION)])],
      assets: [],
    }
    const index = indexComponents([{ store: 'store', model: own }, ...scope.slice(1)])
    expect(index.get(SPRITE_COMPONENT)?.store).toBe('store')
  })
})
