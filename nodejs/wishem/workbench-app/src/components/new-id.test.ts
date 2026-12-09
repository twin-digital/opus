import { describe, expect, it } from 'vitest'
import { newId } from './new-id.js'

describe('newId', () => {
  it('makes a component type ID with a UUID in lowercase', () => {
    expect(newId('ct')).toMatch(/^ct_[0-9a-f-]{36}$/)
  })

  it('makes a field ID with a UUID in lowercase', () => {
    expect(newId('fld')).toMatch(/^fld_[0-9a-f-]{36}$/)
  })

  it('makes a new ID at each call', () => {
    expect(newId('ct')).not.toBe(newId('ct'))
  })
})
