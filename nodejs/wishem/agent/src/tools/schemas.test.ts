import { STORED_WISH_LIMIT } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { addFieldSchema, writeScriptSchema } from './schemas.js'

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
