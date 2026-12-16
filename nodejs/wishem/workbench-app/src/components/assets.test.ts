import type { Asset, ComponentTypeDefinition, Entity, Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import {
  assetImageField,
  assetImageHash,
  assetItems,
  assetLabel,
  assetText,
  assetUses,
  byteEntryOf,
  headerFacts,
  runOnlyItems,
} from './assets.js'

const HASH_A = `sha256-${'a'.repeat(64)}`
const HASH_B = `sha256-${'b'.repeat(64)}`

const IMAGE = 'ct_image'
const SPRITE = 'ct_sprite'
const SOUND = 'ct_sound'
const PICTURE = 'fld_picture'
const SAMPLE = 'fld_sample'
const FIRST = 'fld_first'
const SECOND = 'fld_second'

const definitions: ComponentTypeDefinition[] = [
  { id: IMAGE, label: 'Image', fields: [{ id: PICTURE, label: 'picture', type: 'bytes', accept: ['image/png'] }] },
  {
    id: SPRITE,
    label: 'Sprite',
    fields: [
      { id: FIRST, label: 'first', type: 'asset' },
      { id: SECOND, label: 'second', type: 'asset' },
    ],
  },
  { id: SOUND, label: 'Sound', fields: [{ id: SAMPLE, label: 'sample', type: 'bytes', accept: ['audio/*'] }] },
]

const sprite = (fields: Record<string, string | number>, enabled = true) => ({
  id: 'c_sprite',
  type: SPRITE,
  enabled,
  fields,
})
const entity = (id: string, components: Entity['components']): Entity => ({ id, enabled: true, components })
const asset = (id: string, components: Asset['components'] = []): Asset => ({ id, enabled: true, components })
const model = (parts: Partial<Model>): Model => ({ definitions, entities: [], assets: [], ...parts })

describe('assetUses', () => {
  it('counts the values of the components of an entity', () => {
    const uses = assetUses(
      model({
        entities: [entity('e_1', [sprite({ [FIRST]: 'a_ring' })]), entity('e_2', [sprite({ [FIRST]: 'a_ring' })])],
      }),
    )
    expect(uses.get('a_ring')).toBe(2)
  })

  it('counts the values of the components of an asset', () => {
    const uses = assetUses(model({ assets: [asset('a_other', [sprite({ [SECOND]: 'a_ring' })])] }))
    expect(uses.get('a_ring')).toBe(1)
  })

  it('counts the values of a disabled component', () => {
    const uses = assetUses(model({ entities: [entity('e_1', [sprite({ [FIRST]: 'a_ring' }, false)])] }))
    expect(uses.get('a_ring')).toBe(1)
  })

  it('counts two fields of one component as two uses', () => {
    const uses = assetUses(model({ entities: [entity('e_1', [sprite({ [FIRST]: 'a_ring', [SECOND]: 'a_ring' })])] }))
    expect(uses.get('a_ring')).toBe(2)
  })

  it('does not count a value under an unknown field', () => {
    const uses = assetUses(model({ entities: [entity('e_1', [sprite({ fld_unknown: 'a_ring' })])] }))
    expect(uses.size).toBe(0)
  })

  it('does not count a value of a field that is not an asset field, or a component of an unknown type', () => {
    const uses = assetUses(
      model({
        entities: [
          entity('e_1', [
            { id: 'c_1', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_A } },
            { id: 'c_2', type: 'ct_unknown', enabled: true, fields: { [FIRST]: 'a_ring' } },
          ]),
        ],
      }),
    )
    expect(uses.size).toBe(0)
  })

  it('counts an ID such as constructor', () => {
    const uses = assetUses(model({ entities: [entity('e_1', [sprite({ [FIRST]: 'constructor' })])] }))
    expect(uses.get('constructor')).toBe(1)
    expect(uses.get('toString')).toBeUndefined()
  })

  it('has no use in a model with no value', () => {
    expect(assetUses(model({ entities: [entity('e_1', [sprite({})])] })).size).toBe(0)
  })

  it('does not count a value that is not a string', () => {
    expect(assetUses(model({ entities: [entity('e_1', [sprite({ [FIRST]: 3 })])] })).size).toBe(0)
  })
})

describe('assetUses of an asset-list field', () => {
  const generator = (fields: Record<string, string | string[]>) => ({
    id: 'c_generator',
    type: 'ct_generator',
    enabled: true,
    fields,
  })
  const withList: ComponentTypeDefinition[] = [
    ...definitions,
    { id: 'ct_generator', label: 'Generator', fields: [{ id: 'fld_outputs', label: 'outputs', type: 'asset-list' }] },
  ]

  it('counts each item of a list', () => {
    const uses = assetUses(
      model({
        definitions: withList,
        entities: [entity('e_1', [generator({ fld_outputs: ['a_one', 'a_two'] })])],
      }),
    )
    expect(uses.get('a_one')).toBe(1)
    expect(uses.get('a_two')).toBe(1)
  })

  it('counts one list item and one asset value as two uses', () => {
    const uses = assetUses(
      model({
        definitions: withList,
        entities: [
          entity('e_1', [generator({ fld_outputs: ['a_one'] })]),
          entity('e_2', [sprite({ [FIRST]: 'a_one' })]),
        ],
      }),
    )
    expect(uses.get('a_one')).toBe(2)
  })

  it('counts the list of a component of an asset', () => {
    const uses = assetUses(
      model({ definitions: withList, assets: [asset('a_x', [generator({ fld_outputs: ['a_one'] })])] }),
    )
    expect(uses.get('a_one')).toBe(1)
  })

  it('counts nothing for an empty list, and nothing for a value that is not a list', () => {
    const uses = assetUses(
      model({
        definitions: withList,
        entities: [
          entity('e_1', [generator({ fld_outputs: [] })]),
          entity('e_2', [generator({ fld_outputs: 'a_one' })]),
        ],
      }),
    )
    expect(uses.size).toBe(0)
  })

  it('counts an item that is a key of Object.prototype', () => {
    const uses = assetUses(
      model({ definitions: withList, entities: [entity('e_1', [generator({ fld_outputs: ['constructor'] })])] }),
    )
    expect(uses.get('constructor')).toBe(1)
  })
})

describe('assetLabel', () => {
  it('joins the labels of the components in their order', () => {
    const value = asset('a_1', [
      { id: 'c_1', type: SOUND, enabled: true, fields: {} },
      { id: 'c_2', type: IMAGE, enabled: true, fields: {} },
    ])
    expect(assetLabel(value, definitions)).toBe('Sound, Image')
  })

  it('skips a component of an unknown type', () => {
    const value = asset('a_1', [
      { id: 'c_1', type: 'ct_unknown', enabled: true, fields: {} },
      { id: 'c_2', type: IMAGE, enabled: true, fields: {} },
    ])
    expect(assetLabel(value, definitions)).toBe('Image')
  })

  it('gives Asset for an asset with no label', () => {
    expect(assetLabel(asset('a_1'), definitions)).toBe('Asset')
  })
})

describe('assetImageHash', () => {
  const holder = (...components: [string, string, unknown][]) =>
    asset(
      'a_1',
      components.map(([type, field, value], index) => ({
        id: `c_${index}`,
        type,
        enabled: true,
        fields: { [field]: value as string },
      })),
    )
  const withAccept = (accept: string[]): ComponentTypeDefinition[] => [
    { id: IMAGE, label: 'Image', fields: [{ id: PICTURE, label: 'picture', type: 'bytes', accept }] },
  ]

  it('gives the first hash of two, in the order of the components', () => {
    const value = asset('a_1', [
      { id: 'c_0', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_B } },
      { id: 'c_1', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_A } },
    ])
    expect(assetImageHash(value, definitions)).toBe(HASH_B)
  })

  it('gives the hash of a field with accept */*', () => {
    expect(assetImageHash(holder([IMAGE, PICTURE, HASH_A]), withAccept(['*/*']))).toBe(HASH_A)
  })

  it('gives the hash of a field with accept image/*', () => {
    expect(assetImageHash(holder([IMAGE, PICTURE, HASH_A]), withAccept(['image/*']))).toBe(HASH_A)
  })

  it('gives the hash of a field with an item that starts with image/', () => {
    expect(assetImageHash(holder([IMAGE, PICTURE, HASH_A]), withAccept(['audio/*', 'image/png']))).toBe(HASH_A)
  })

  it('gives no hash for a field that accepts only audio/*', () => {
    expect(assetImageHash(holder([SOUND, SAMPLE, HASH_A]), definitions)).toBeUndefined()
  })

  it('gives no hash for a value that is not a hash', () => {
    expect(assetImageHash(holder([IMAGE, PICTURE, 'not-a-hash']), definitions)).toBeUndefined()
  })

  it('gives no hash for a value that is not a string', () => {
    expect(assetImageHash(holder([IMAGE, PICTURE, 7]), definitions)).toBeUndefined()
  })

  it('goes on to the next value when the first is not a hash', () => {
    const value = asset('a_1', [
      { id: 'c_0', type: IMAGE, enabled: true, fields: { [PICTURE]: 'bad' } },
      { id: 'c_1', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_A } },
    ])
    expect(assetImageHash(value, definitions)).toBe(HASH_A)
  })

  it('gives no hash with no component and for a component of an unknown type', () => {
    expect(assetImageHash(asset('a_1'), definitions)).toBeUndefined()
    expect(assetImageHash(holder(['ct_unknown', PICTURE, HASH_A]), definitions)).toBeUndefined()
  })
})

describe('assetImageField', () => {
  const TWO = 'ct_two'
  const LEFT = 'fld_left'
  const RIGHT = 'fld_right'
  const twoFields: ComponentTypeDefinition[] = [
    {
      id: TWO,
      label: 'Two',
      fields: [
        { id: LEFT, label: 'left', type: 'bytes', accept: ['image/png'] },
        { id: RIGHT, label: 'right', type: 'bytes', accept: ['image/jpeg', 'image/png'] },
      ],
    },
  ]
  const two = (fields: Record<string, string>) => asset('a_1', [{ id: 'c_two', type: TWO, enabled: true, fields }])

  it('gives the field of the hash that the header shows', () => {
    expect(assetImageField(two({ [RIGHT]: HASH_A }), twoFields)).toEqual({
      component: 'c_two',
      field: RIGHT,
      accept: ['image/jpeg', 'image/png'],
    })
  })

  it('gives the second field when the first has no value and the second has a hash', () => {
    expect(assetImageField(two({ [RIGHT]: HASH_B }), twoFields)?.field).toBe(RIGHT)
  })

  it('gives the first image field with no hash', () => {
    expect(assetImageField(two({}), twoFields)).toEqual({ component: 'c_two', field: LEFT, accept: ['image/png'] })
  })

  it('gives the field of the first hash of two components', () => {
    const value = asset('a_1', [
      { id: 'c_0', type: IMAGE, enabled: true, fields: {} },
      { id: 'c_1', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_A } },
    ])
    expect(assetImageField(value, definitions)?.component).toBe('c_1')
  })

  it('gives nothing for an asset with no image field', () => {
    expect(assetImageField(asset('a_1'), definitions)).toBeUndefined()
    expect(
      assetImageField(
        asset('a_1', [{ id: 'c_s', type: SOUND, enabled: true, fields: { [SAMPLE]: HASH_A } }]),
        definitions,
      ),
    ).toBeUndefined()
  })
})

describe('assetItems', () => {
  it('gives one item for each asset in the order of the model', () => {
    const items = assetItems(
      model({
        assets: [
          asset('a_5f0e1d2c-aaaa', [{ id: 'c_0', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_A } }]),
          { id: 'a_77aa12bc-bbbb', enabled: false, components: [] },
        ],
        entities: [entity('e_1', [sprite({ [FIRST]: 'a_5f0e1d2c-aaaa' })])],
      }),
    )
    expect(items).toEqual([
      {
        id: 'a_5f0e1d2c-aaaa',
        label: 'Image',
        shortId: 'a_5f0e1d2c',
        enabled: true,
        uses: 1,
        hash: HASH_A,
        terms: ['Image', 'Image', 'a_5f0e1d2c-aaaa'],
      },
      {
        id: 'a_77aa12bc-bbbb',
        label: 'Asset',
        shortId: 'a_77aa12bc',
        enabled: false,
        uses: 0,
        terms: ['Asset', 'a_77aa12bc-bbbb'],
      },
    ])
    expect('hash' in (items[1] ?? {})).toBe(false)
  })

  it('gives each item the terms of the asset, with the file names of its paths', () => {
    const items = assetItems(
      model({
        assets: [asset('a_5f0e1d2c-aaaa', [{ id: 'c_0', type: IMAGE, enabled: true, fields: {} }]), asset('a_2')],
      }),
      { 'a_5f0e1d2c-aaaa': ['art/rings/ring.png'] },
    )
    expect(items[0]?.terms).toEqual(['ring', 'Image', 'a_5f0e1d2c-aaaa', 'ring.png'])
    expect(items[1]?.terms).toEqual(['Asset', 'a_2'])
  })

  it('gives no item for a model with no asset', () => {
    expect(assetItems(model({}))).toEqual([])
  })

  it('gives 0 uses for an asset whose ID is an Object.prototype key', () => {
    expect(assetItems(model({ assets: [asset('constructor')] }))[0]?.uses).toBe(0)
  })
})

describe('assetUses of an image-list field', () => {
  const snap = (images: unknown) => ({
    id: 'c_snap',
    type: 'ct_snap',
    enabled: true,
    fields: { fld_images: images } as never,
  })
  const withImages: ComponentTypeDefinition[] = [
    ...definitions,
    { id: 'ct_snap', label: 'Snap', fields: [{ id: 'fld_images', label: 'images', type: 'image-list' }] },
  ]
  const item = (candidate?: string) => ({ image: HASH_A, ...(candidate === undefined ? {} : { candidate }), notes: {} })

  it('counts each candidate of a list', () => {
    const uses = assetUses(
      model({
        definitions: withImages,
        entities: [entity('e_1', [snap([item('a_one'), item('a_two'), item('a_one')])])],
      }),
    )
    expect(uses.get('a_one')).toBe(2)
    expect(uses.get('a_two')).toBe(1)
  })

  it('counts no item with no candidate', () => {
    const uses = assetUses(model({ definitions: withImages, entities: [entity('e_1', [snap([item(), item()])])] }))
    expect(uses.size).toBe(0)
  })

  it('counts a candidate with an asset value and with a candidate in a component of an asset', () => {
    const uses = assetUses(
      model({
        definitions: withImages,
        entities: [entity('e_1', [snap([item('a_one')]), sprite({ [FIRST]: 'a_one' })])],
        assets: [asset('a_x', [snap([item('a_one')])])],
      }),
    )
    expect(uses.get('a_one')).toBe(3)
  })

  it('counts nothing for an empty list or a value that is not a list', () => {
    const uses = assetUses(
      model({ definitions: withImages, entities: [entity('e_1', [snap([])]), entity('e_2', [snap('a_one')])] }),
    )
    expect(uses.size).toBe(0)
  })
})

describe('the label of an asset with a name or a file', () => {
  const NAMED: ComponentTypeDefinition = {
    id: 'ct_named',
    label: 'Image',
    fields: [{ id: 'fld_name', label: 'Name', type: 'string' }],
  }
  const PALETTE: ComponentTypeDefinition = { id: 'ct_palette', label: 'Palette', fields: [] }
  const all = [...definitions, NAMED, PALETTE]
  const of = (id: string, type: string, fields: Record<string, string> = {}) =>
    asset(id, [{ id: 'c_0', type, enabled: true, fields }])

  it('gives the stem of the first path', () => {
    const value = of('a_1', IMAGE)
    expect(assetLabel(value, all, ['assets/gold-ring.png', 'assets/other.png'])).toBe('gold-ring')
  })

  it('gives the name in place of the stem, and the stem again with no value', () => {
    const paths = ['assets/ring.png']
    expect(assetLabel(of('a_1', 'ct_named', { fld_name: 'Bright ring' }), all, paths)).toBe('Bright ring')
    expect(assetLabel(of('a_1', 'ct_named'), all, paths)).toBe('ring')
  })

  it('gives the labels of the types with no path and with an empty stem', () => {
    expect(assetLabel(of('a_1', 'ct_palette'), all)).toBe('Palette')
    expect(assetLabel(of('a_1', 'ct_palette'), all, [])).toBe('Palette')
    expect(assetLabel(of('a_1', 'ct_palette'), all, ['assets/'])).toBe('Palette')
  })

  it('gives the label, a dot, and the short ID as the text', () => {
    const value = of('a_5f0e1d2c-aaaa', IMAGE)
    expect(assetText(value, all, ['assets/iron-ring.png'])).toBe('iron-ring · a_5f0e1d2c')
    expect(assetText(value, all)).toBe('Image · a_5f0e1d2c')
  })

  it('gives each item of assetItems the label of its own paths', () => {
    const items = assetItems(model({ definitions: all, assets: [of('a_1', IMAGE), of('a_2', 'ct_palette')] }), {
      a_1: ['assets/moon.png'],
    })
    expect(items.map((item) => item.label)).toEqual(['moon', 'Palette'])
  })

  it('gives no path of Object.prototype to an asset with such an ID', () => {
    expect(assetItems(model({ assets: [asset('constructor')] }), {})[0]?.label).toBe('Asset')
  })
})

describe('byteEntryOf', () => {
  const entry = { mediaType: 'image/png', size: 70, width: 2, height: 2 }

  it('gives undefined with no hash, no part, or a part that is not an object', () => {
    expect(byteEntryOf({ [HASH_A]: entry }, undefined)).toBeUndefined()
    expect(byteEntryOf(undefined, HASH_A)).toBeUndefined()
    expect(byteEntryOf('text', HASH_A)).toBeUndefined()
    expect(byteEntryOf(null, HASH_A)).toBeUndefined()
  })

  it('gives undefined with no entry for the hash, and for an entry that is not an object', () => {
    expect(byteEntryOf({ [HASH_B]: entry }, HASH_A)).toBeUndefined()
    expect(byteEntryOf({ [HASH_A]: 'x' }, HASH_A)).toBeUndefined()
    expect(byteEntryOf({}, 'constructor')).toBeUndefined()
  })

  it('gives undefined for a media type that is not a string', () => {
    expect(byteEntryOf({ [HASH_A]: { ...entry, mediaType: 3 } }, HASH_A)).toBeUndefined()
  })

  it('gives the entry with its size', () => {
    expect(byteEntryOf({ [HASH_A]: entry }, HASH_A)).toEqual(entry)
  })

  it('gives an entry with no size for a width or a height that is not a positive integer', () => {
    const bad = [0, -1, 1.5, '2', Number.NaN]
    for (const width of bad) {
      expect(byteEntryOf({ [HASH_A]: { ...entry, width } }, HASH_A)).toEqual({ mediaType: 'image/png', size: 70 })
    }
    expect(byteEntryOf({ [HASH_A]: { ...entry, height: 0 } }, HASH_A)).toEqual({ mediaType: 'image/png', size: 70 })
  })

  it('gives the same object while the entry is the same object', () => {
    const part = { [HASH_A]: entry, [HASH_B]: { ...entry, width: 0 } }
    expect(byteEntryOf(part, HASH_A)).toBe(byteEntryOf(part, HASH_A))
    expect(byteEntryOf(part, HASH_B)).toBe(byteEntryOf(part, HASH_B))
    expect(byteEntryOf({ [HASH_A]: entry }, HASH_A)).toBe(byteEntryOf(part, HASH_A))
  })
})

describe('headerFacts', () => {
  it('gives none and none with no hash', () => {
    expect(headerFacts(undefined, undefined, 0)).toEqual({ mediaType: 'none', size: 'none', uses: '0 uses' })
  })

  it('gives unknown and unknown for a hash with no entry', () => {
    expect(headerFacts(HASH_A, undefined, 2)).toEqual({ mediaType: 'unknown', size: 'unknown', uses: '2 uses' })
  })

  it('gives the media type and unknown for an entry with no width or no height', () => {
    expect(headerFacts(HASH_A, { mediaType: 'image/png', size: 7 }, 1).size).toBe('unknown')
    expect(headerFacts(HASH_A, { mediaType: 'image/png', size: 7, width: 2 }, 1)).toEqual({
      mediaType: 'image/png',
      size: 'unknown',
      uses: '1 use',
    })
    expect(headerFacts(HASH_A, { mediaType: 'image/png', size: 7, height: 2 }, 1).size).toBe('unknown')
  })

  it('gives the media type and the width and height with the sign U+00D7', () => {
    expect(headerFacts(HASH_A, { mediaType: 'image/png', size: 70, width: 3, height: 1 }, 1)).toEqual({
      mediaType: 'image/png',
      size: '3 \u00d7 1 px',
      uses: '1 use',
    })
  })
})

describe('runOnlyItems', () => {
  const ring = asset('a_5f0e1d2c-aaaa', [{ id: 'c_0', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_A } }])
  const glow = asset('a_9c8b7a6d-cccc', [{ id: 'c_1', type: IMAGE, enabled: true, fields: { [PICTURE]: HASH_B } }])
  const more = asset('a_11223344-dddd')

  it('gives no item for an asset in both models', () => {
    expect(runOnlyItems(model({ assets: [ring] }), model({ assets: [ring] }))).toEqual([])
  })

  it('gives one item with runOnly for an asset of the live model only, with the uses of the live model', () => {
    const live = model({ assets: [ring, glow], entities: [entity('e_1', [sprite({ [FIRST]: glow.id })])] })
    expect(runOnlyItems(model({ assets: [ring] }), live)).toEqual([
      {
        id: glow.id,
        label: 'Image',
        shortId: 'a_9c8b7a6d',
        enabled: true,
        uses: 1,
        hash: HASH_B,
        terms: ['Image', 'Image', glow.id],
        runOnly: true,
      },
    ])
  })

  it('keeps the order of the live model', () => {
    const items = runOnlyItems(model({}), model({ assets: [more, ring, glow] }))
    expect(items.map(({ id }) => id)).toEqual([more.id, ring.id, glow.id])
  })

  it('gives no item with no live asset', () => {
    expect(runOnlyItems(model({ assets: [ring] }), model({}))).toEqual([])
  })

  it('gives the file stem as the label when the files name the asset', () => {
    const items = runOnlyItems(model({}), model({ assets: [more] }), { [more.id]: ['assets/spark.png'] })
    expect(items[0]?.label).toBe('spark')
  })

  it('leaves runOnly out of assetItems', () => {
    expect('runOnly' in (assetItems(model({ assets: [ring] }))[0] ?? {})).toBe(false)
  })
})
