import { describe, expect, it } from 'vitest'
import { stageScale } from './stage-scale.js'

const free = { width: 600, height: 300 }

describe('stageScale', () => {
  it('keeps a picture that fits at 1', () => {
    expect(stageScale(free, { width: 600, height: 300 })).toBe(1)
  })

  it('does not scale a small picture up', () => {
    expect(stageScale(free, { width: 100, height: 50 })).toBe(1)
  })

  it('fits the width of a wide picture', () => {
    expect(stageScale(free, { width: 960, height: 300 })).toBe(0.625)
  })

  it('fits the height of a tall picture', () => {
    expect(stageScale(free, { width: 600, height: 400 })).toBe(0.75)
  })

  it('takes the smaller of the two factors', () => {
    expect(stageScale(free, { width: 750, height: 600 })).toBe(0.5)
    expect(stageScale(free, { width: 800, height: 500 })).toBe(0.6)
  })

  it('stops at 0.5', () => {
    expect(stageScale(free, { width: 2000, height: 1500 })).toBe(0.5)
  })

  it('gives 1 when a size is not known', () => {
    expect(stageScale({ width: 0, height: 0 }, { width: 900, height: 480 })).toBe(1)
    expect(stageScale(free, { width: 0, height: 0 })).toBe(1)
  })
})
