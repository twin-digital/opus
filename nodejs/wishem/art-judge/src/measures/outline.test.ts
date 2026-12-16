import { describe, expect, it } from 'vitest'
import { gridImage } from '../test-images.js'
import { outlineMeasure, sameColour } from './outline.js'

const colours = { d: '#1a1c2c', e: '#333c57', l: '#f4f4f4', o: '#ff00ff', p: '#00ff00' }
const thresholds = { outlineLightness: 0.35, outlineCoverage: 0.9 }
const required = { rule: 'required' as const }

describe('outlineMeasure', () => {
  it('gives coverage 1 and a match for a one-pixel dark outline', () => {
    const image = gridImage(['ddddd', 'dllld', 'dllld', 'dllld', 'ddddd'], colours)
    expect(outlineMeasure(image, required, thresholds)).toEqual({ coverage: 1, mode: '#1a1c2c', match: true })
  })

  it('treats the canvas edge as outside', () => {
    const image = gridImage(['ll', 'll'], colours)
    expect(outlineMeasure(image, required, thresholds)).toEqual({ coverage: 0, mode: '#f4f4f4', match: false })
  })

  it('counts the declared outline colour even when it is light', () => {
    const image = gridImage(['ooo', 'ooo', 'ooo'], colours)
    const brief = { rule: 'required' as const, colour: '#ff00ff' }
    expect(outlineMeasure(image, brief, thresholds).coverage).toBe(1)
  })

  it('gives the lower colour for a tie of the most frequent boundary colour', () => {
    const image = gridImage(['ld'], colours)
    expect(outlineMeasure(image, required, thresholds).mode).toBe('#1a1c2c')
    const swapped = gridImage(['pl'], colours)
    expect(outlineMeasure(swapped, required, thresholds).mode).toBe('#00ff00')
  })

  it('matches a brief with no outline when the coverage is below 0.5', () => {
    const image = gridImage(['ll', 'll'], colours)
    expect(outlineMeasure(image, { rule: 'none' }, thresholds).match).toBe(true)
    const dark = gridImage(['dd', 'dd'], colours)
    expect(outlineMeasure(dark, { rule: 'none' }, thresholds).match).toBe(false)
  })

  it('does not match a required outline below the coverage threshold', () => {
    const image = gridImage(['ddddd', 'dllld', 'dllll', 'dllld', 'ddddd'], colours)
    expect(outlineMeasure(image, required, { ...thresholds, outlineCoverage: 0.95 }).match).toBe(false)
  })

  it('gives an empty mode for a sprite with no pixel', () => {
    expect(outlineMeasure(gridImage(['..', '..'], colours), required, thresholds)).toEqual({
      coverage: 0,
      mode: '',
      match: false,
    })
  })
})

describe('sameColour', () => {
  it('gives 0.75 for 6 sprites of one outline colour and 2 of another', () => {
    const modes = ['#1a1c2c', '#1a1c2c', '#1a1c2c', '#1a1c2c', '#1a1c2c', '#1a1c2c', '#333c57', '#333c57']
    expect(sameColour(modes)).toBe(0.75)
  })

  it('breaks a tie with the lower colour', () => {
    expect(sameColour(['#333c57', '#1a1c2c', '#1a1c2c', '#333c57', '#333c57', '#1a1c2c', '#aaaaaa'])).toBeCloseTo(
      3 / 7,
      10,
    )
  })

  it('gives 0 for no sprite', () => {
    expect(sameColour([])).toBe(0)
  })
})
