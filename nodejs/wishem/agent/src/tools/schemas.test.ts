import { STORED_WISH_LIMIT } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import {
  addAssetSchema,
  addComponentSchema,
  addComponentTypeSchema,
  addEntitySchema,
  addFieldSchema,
  checkScriptSchema,
  checkViewSchema,
  editScriptSchema,
  editViewSchema,
  setFieldSchema,
  writeViewSchema,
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

describe('the schemas of the script tools and the sidecar secrets', () => {
  const sidecar = { componentType: 'ct_x', secrets: ['fake-key-5f2c'] }
  const withSecrets = (secrets: unknown) => ({ ...base, sidecar: { componentType: 'ct_x', secrets } })

  it('checkScript and writeScript take sidecar.secrets', () => {
    expect(checkScriptSchema.parse({ ...base, sidecar }).sidecar?.secrets).toEqual(['fake-key-5f2c'])
    expect(writeScriptSchema.parse({ ...base, sidecar }).sidecar?.secrets).toEqual(['fake-key-5f2c'])
  })

  it('takes [], no secrets, and any list of strings', () => {
    expect(checkScriptSchema.safeParse(withSecrets([])).success).toBe(true)
    expect(checkScriptSchema.safeParse({ ...base, sidecar: { componentType: 'ct_x' } }).success).toBe(true)
    expect(checkScriptSchema.safeParse(withSecrets(['Bad_Name'])).success).toBe(true)
  })

  it('refuses secrets that are not a list of strings', () => {
    expect(checkScriptSchema.safeParse(withSecrets('a')).success).toBe(false)
    expect(checkScriptSchema.safeParse(withSecrets([1])).success).toBe(false)
  })

  it('checkView and writeView drop the key secrets', () => {
    expect(checkViewSchema.parse({ ...base, sidecar }).sidecar).toEqual({ componentType: 'ct_x' })
    expect(writeViewSchema.parse({ ...base, sidecar }).sidecar).toEqual({ componentType: 'ct_x' })
  })
})

describe('editScriptSchema and editViewSchema', () => {
  const edit = { old: 'a', new: 'b' }
  const args = { target: 'product', name: 'Flame', edits: [edit] }

  it.each([
    ['editScriptSchema', editScriptSchema],
    ['editViewSchema', editViewSchema],
  ])('%s takes 1 to 50 edits and an empty new', (_, schema) => {
    expect(schema.safeParse(args).success).toBe(true)
    expect(schema.safeParse({ ...args, edits: [{ old: 'a', new: '' }] }).success).toBe(true)
    expect(schema.safeParse({ ...args, edits: Array.from({ length: 50 }, () => edit) }).success).toBe(true)
  })

  it.each([
    ['editScriptSchema', editScriptSchema],
    ['editViewSchema', editViewSchema],
  ])('%s refuses no edits, an empty list, 51 edits, and an empty old', (_, schema) => {
    expect(schema.safeParse({ target: 'product', name: 'Flame' }).success).toBe(false)
    expect(schema.safeParse({ ...args, edits: [] }).success).toBe(false)
    expect(schema.safeParse({ ...args, edits: Array.from({ length: 51 }, () => edit) }).success).toBe(false)
    expect(schema.safeParse({ ...args, edits: [{ old: '', new: 'b' }] }).success).toBe(false)
  })

  it.each([
    ['editScriptSchema', editScriptSchema],
    ['editViewSchema', editViewSchema],
  ])('%s has no key code', (_, schema) => {
    expect(Object.keys(schema.shape)).not.toContain('code')
    expect(Object.keys(schema.shape)).toContain('edits')
  })

  it('editScriptSchema takes a wish, and editViewSchema has no wish', () => {
    expect(editScriptSchema.safeParse({ ...args, wish: 'a' }).success).toBe(true)
    expect(Object.keys(editViewSchema.shape)).not.toContain('wish')
  })
})

describe('the descriptions of the field arguments and component-list', () => {
  it('names the type component-list for requires', () => {
    expect(addFieldSchema.shape.requires.description).toContain('"component-list"')
  })

  it('names the list of component IDs for a value', () => {
    expect(setFieldSchema.shape.value.description).toContain('component IDs')
  })
})
