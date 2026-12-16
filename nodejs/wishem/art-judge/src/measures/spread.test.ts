import { describe, expect, it } from 'vitest'
import { spreadOf } from './spread.js'

describe('spreadOf', () => {
  it('gives 0.25 for 7 equal values and one of 3 times', () => {
    expect(spreadOf([4, 4, 4, 4, 4, 4, 4, 12])).toBe(0.25)
  })

  it('gives 0 for equal values', () => {
    expect(spreadOf([5, 5, 5])).toBe(0)
  })

  it('is more with the odd sprite than without', () => {
    expect(spreadOf([4, 4, 4, 4, 4, 4, 4, 12])).toBeGreaterThan(spreadOf([4, 4, 4, 4, 4, 4, 4]))
  })

  it('uses the mean of the two middle values as the median', () => {
    expect(spreadOf([1, 3])).toBe(0.5)
  })

  it('gives the mean absolute deviation for a median of 0', () => {
    expect(spreadOf([0, 0, 0, 4])).toBe(1)
  })

  it('gives 0 for no value', () => {
    expect(spreadOf([])).toBe(0)
  })
})
