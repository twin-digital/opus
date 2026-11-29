import { describe, expect, it } from 'vitest'
import { isFieldRequirementList } from './references.js'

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
