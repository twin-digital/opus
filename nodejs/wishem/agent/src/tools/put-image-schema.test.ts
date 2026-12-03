import { describe, expect, it } from 'vitest'
import { putImageSchema } from './schemas.js'

const pixels = (rows: string[]) => ({ target: 'product', pixels: { palette: { a: '#fff' }, rows } })
const row = (length: number) => 'a'.repeat(length)

describe('putImageSchema limits', () => {
  it('accepts 128 rows and refuses 129', () => {
    expect(putImageSchema.safeParse(pixels(Array.from({ length: 128 }, () => 'a'))).success).toBe(true)
    expect(putImageSchema.safeParse(pixels(Array.from({ length: 129 }, () => 'a'))).success).toBe(false)
  })

  it('accepts a row of 256 UTF-16 units and refuses 257', () => {
    expect(putImageSchema.safeParse(pixels([row(256)])).success).toBe(true)
    expect(putImageSchema.safeParse(pixels([row(257)])).success).toBe(false)
  })

  it('accepts 262144 characters of svg and refuses one more', () => {
    expect(putImageSchema.safeParse({ target: 'product', svg: row(262144) }).success).toBe(true)
    expect(putImageSchema.safeParse({ target: 'product', svg: row(262145) }).success).toBe(false)
  })
})
