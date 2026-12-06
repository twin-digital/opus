import { STORED_WISH_LIMIT } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import {
  addAssetSchema,
  addComponentSchema,
  addComponentTypeSchema,
  addEntitySchema,
  addFieldSchema,
  writeScriptSchema,
} from './schemas.js'

const base = { target: 'product', name: 'Flame', code: 'export default {}' }

describe('writeScriptSchema wish', () => {
  it('takes no wish', () => {
    expect(writeScriptSchema.safeParse(base).success).toBe(true)
  })

  it('takes a wish of one character and of the limit', () => {
    expect(writeScriptSchema.safeParse({ ...base, wish: 'a' }).success).toBe(true)
    expect(writeScriptSchema.safeParse({ ...base, wish: 'a'.repeat(STORED_WISH_LIMIT) }).success).toBe(true)
  })

  it('refuses a wish one over the limit', () => {
    expect(writeScriptSchema.safeParse({ ...base, wish: 'a'.repeat(STORED_WISH_LIMIT + 1) }).success).toBe(false)
  })

  it('refuses an empty wish', () => {
    expect(writeScriptSchema.safeParse({ ...base, wish: '' }).success).toBe(false)
  })

  it('refuses a wish that is not a string', () => {
    expect(writeScriptSchema.safeParse({ ...base, wish: 5 }).success).toBe(false)
    expect(writeScriptSchema.safeParse({ ...base, wish: { text: 'a' } }).success).toBe(false)
  })
})

describe('addFieldSchema requires', () => {
  it('names the types asset and asset-list in its description', () => {
    const description = addFieldSchema.shape.requires.description ?? ''
    expect(description).toContain('"asset" and the type "asset-list"')
  })
})

describe('the schemas of the change tools and image-list', () => {
  const HASH = `sha256-${'1'.repeat(64)}`
  const item = { image: HASH, candidate: 'a_x', notes: { kept: true } }
  const component = (value: unknown) => ({ type: 'ct_x', fields: { fld_x: value } })

  it('addField takes the type image-list', () => {
    const call = { target: 'workbench', componentType: 'ct_x', label: 'images', type: 'image-list' }
    expect(addFieldSchema.safeParse(call).success).toBe(true)
  })

  it('addComponentType takes a field of the type image-list', () => {
    const call = { target: 'workbench', label: 'Step', fields: [{ label: 'images', type: 'image-list' }] }
    expect(addComponentTypeSchema.safeParse(call).success).toBe(true)
  })

  it.each([
    [
      'addEntity',
      (value: unknown) => addEntitySchema.safeParse({ target: 'workbench', components: [component(value)] }),
    ],
    ['addAsset', (value: unknown) => addAssetSchema.safeParse({ target: 'workbench', components: [component(value)] })],
    [
      'addComponent',
      (value: unknown) => addComponentSchema.safeParse({ target: 'workbench', entity: 'e_x', ...component(value) }),
    ],
  ])('%s takes an image-list value and refuses an item with an extra key', (_name, parse) => {
    expect(parse([item]).success).toBe(true)
    expect(parse([]).success).toBe(true)
    expect(parse([{ ...item, extra: 1 }]).success).toBe(false)
    expect(parse([{ image: HASH }]).success).toBe(false)
  })
})
