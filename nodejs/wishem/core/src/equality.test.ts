import { describe, expect, it } from 'vitest'
import { deepFreeze } from './equality.js'

describe('deepFreeze', () => {
  it('ends for a value that holds itself', () => {
    const value: Record<string, unknown> = {}
    value.self = value
    expect(() => deepFreeze(value)).not.toThrow()
    expect(Object.isFrozen(value)).toBe(true)
  })
})
