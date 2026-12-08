// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { stats } from './stats.ts'

describe('Each result gives the median, the 95th percentile, and the maximum', () => {
  it('A known list', () => {
    const samples = Array.from({ length: 100 }, (_item, index) => index + 1)

    expect(stats(samples)).toEqual({ median: 50.5, p95: 95, max: 100 })
  })

  it('sorts the samples by number and does not change the list', () => {
    const samples = [10, 9, 100]

    expect(stats(samples)).toEqual({ median: 10, p95: 100, max: 100 })
    expect(samples).toEqual([10, 9, 100])
  })

  it('gives the one sample three times', () => {
    expect(stats([7.5])).toEqual({ median: 7.5, p95: 7.5, max: 7.5 })
  })

  it('throws for an empty list', () => {
    expect(() => stats([])).toThrow('no sample')
  })
})
