// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { linkSizeCases, linkSizeLine, measureLinkSize } from './link-size.ts'

const casesOf = (kind: 'nine movers' | 'three fields') => linkSizeCases.filter((entry) => entry.kind === kind)

const STEPS = [50, 33, 16]

describe('The link message of a tick of the full size is small', () => {
  it('measures the 6 cases', () => {
    expect(linkSizeCases.map(({ kind, step, limit }) => [kind, step, limit])).toEqual([
      ...STEPS.map((step) => ['nine movers', step, 8000]),
      ...STEPS.map((step) => ['three fields', step, 1000]),
    ])
  })

  it.each(casesOf('nine movers'))('Nine movers, $step ms', async (entry) => {
    const result = await measureLinkSize(entry)

    expect(result.ticks).toHaveLength(101)
    expect(result.fields).toEqual(Array.from({ length: 102 }, () => 18))
    expect(Math.max(...result.ticks)).toBeLessThan(8000)
    expect(result.differences).toEqual([])
  })

  it.each(casesOf('three fields'))('Three fields, $step ms', async (entry) => {
    const result = await measureLinkSize(entry)

    expect(result.ticks).toHaveLength(101)
    expect(result.fields).toEqual(Array.from({ length: 102 }, () => 3))
    expect(Math.max(...result.ticks)).toBeLessThan(1000)
    expect(result.differences).toEqual([])
  })

  it.each(linkSizeCases)('A tick after an update/send input: $kind, $step ms', async (entry) => {
    const result = await measureLinkSize(entry)

    expect(result.entities).toBe(95)
    expect(result.now).toBe(102 * entry.step)
    // A tick after a send holds each write whole, so it is much larger than a usual tick.
    expect(result.afterSend).toBeGreaterThan(1.5 * result.ticks[100])
    expect(result.afterSend).toBeLessThan(entry.limit)
    expect(result.largest).toBe(Math.max(...result.ticks, result.afterSend))
  })

  it('writes one line for a case', () => {
    expect(linkSizeLine({ kind: 'nine movers', step: 50, limit: 8000 }, 3104)).toBe(
      'nine movers, 50 ms: largest 3104 bytes, limit 8000',
    )
  })
})
