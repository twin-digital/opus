import { describe, expect, it } from 'vitest'
import { compareResults } from './compare.js'
import { InputError } from './inputs.js'

const result = (judgeVersion: string, h: number, s: number | null, rating: number | null) => ({
  judgeVersion,
  totals: { h, s, rating },
})
const health = (judgeVersion: string) => ({ judgeVersion, minDiff: 4, ratingMinDiff: 40 })

describe('compareResults', () => {
  it('reports no change for a change of the S total below the noise', () => {
    const lines = compareResults(result('h2-a', 50, 61, 1500), result('h2-a', 50, 63.5, 1500), health('h2-a'))
    expect(lines).toEqual([
      'H total: no change (+0.00)',
      'S total: no change (+2.5, noise 4.0)',
      'Rating: no change (+0.0, noise 40.0)',
    ])
  })

  it('reports up and down for a change at or above the noise', () => {
    const lines = compareResults(result('h2-a', 50, 61, 1500), result('h2-a', 52.5, 65, 1620), health('h2-a'))
    expect(lines).toEqual(['H total: up (+2.50)', 'S total: up (+4.0, noise 4.0)', 'Rating: up (+120.0, noise 40.0)'])
    expect(compareResults(result('h2-a', 50, 65, 1620), result('h2-a', 40, 61, 1500), health('h2-a'))).toEqual([
      'H total: down (-10.00)',
      'S total: down (-4.0, noise 4.0)',
      'Rating: down (-120.0, noise 40.0)',
    ])
  })

  it('names a total that one result does not have', () => {
    const lines = compareResults(result('h2-a', 50, null, null), result('h2-a', 50, 63, 1500), health('h2-a'))
    expect(lines.slice(1)).toEqual(['S total: not compared (no value)', 'Rating: not compared (no value)'])
  })

  it('refuses two judge versions and names each version', () => {
    const run = () => compareResults(result('h2-a', 1, 1, 1), result('h2-b', 1, 1, 1), health('h2-a'))
    expect(run).toThrow(InputError)
    expect(run).toThrow(/h2-a.*h2-b|h2-b.*h2-a/)
    expect(() => compareResults(result('h2-a', 1, 1, 1), result('h2-a', 1, 1, 1), health('h2-c'))).toThrow(/h2-c/)
  })
})
