import { describe, expect, it } from 'vitest'
import type { Brief, Slot } from '../inputs.js'
import { gridImage, solidImage } from '../test-images.js'
import { gridMeasure, paletteMeasure, sizeMeasure } from './floors.js'

const BLACK = '#000000'
const WHITE = '#ffffff'
const GREY = '#777777'
const RED = '#ff0000'

const brief = (permit?: Brief['permit']): Brief => ({
  palette: [BLACK, WHITE],
  pixelScale: 1,
  outline: { rule: 'none' },
  light: 'top-left',
  mood: 'calm',
  background: 'bg',
  slots: {},
  ...(permit === undefined ? {} : { permit }),
})

const slot = (name: string, width: number, height: number): Slot => ({ name, width, height, description: name })

describe('paletteMeasure', () => {
  const s = slot('a', 10, 1)

  it('gives share 1 and no other colour when each pixel is in the palette', () => {
    const image = gridImage(['bwbwbwbwbw'], { b: BLACK, w: WHITE })
    expect(paletteMeasure(image, s, brief(), 0.98)).toEqual({ share: 1, offPalette: 0, pass: true })
  })

  it('fails with share 0.9 and one other colour for 10 % of one off colour', () => {
    const image = gridImage(['bbbbbbbbbr'], { b: BLACK, r: RED })
    expect(paletteMeasure(image, s, brief(), 0.98)).toEqual({ share: 0.9, offPalette: 1, pass: false })
  })

  it('counts distinct off-palette colours once', () => {
    const image = gridImage(['bbbbbrrgg.'], { b: BLACK, r: RED, g: GREY })
    const result = paletteMeasure(image, s, brief(), 0.5)
    expect(result.offPalette).toBe(2)
    expect(result.share).toBeCloseTo(5 / 9, 10)
    expect(result.pass).toBe(true)
  })

  it('passes when the share equals the floor', () => {
    const image = gridImage(['bbbbbbbbbr'], { b: BLACK, r: RED })
    expect(paletteMeasure(image, s, brief(), 0.9).pass).toBe(true)
  })

  it('gives share 1 for an image with no opaque pixel', () => {
    const image = gridImage(['..........'], {})
    expect(paletteMeasure(image, s, brief(), 0.98)).toEqual({ share: 1, offPalette: 0, pass: true })
  })

  it('ignores half pixels', () => {
    const image = gridImage(['b.........', '.........x'], { b: BLACK, x: '#ff000080' })
    expect(paletteMeasure(image, slot('a', 10, 2), brief(), 0.98).share).toBe(1)
  })

  it('passes a missing slot with null measures', () => {
    expect(paletteMeasure(null, s, brief(), 0.98)).toEqual({ share: null, offPalette: null, pass: true })
  })
})

describe('gridMeasure', () => {
  it('passes a hard-edged sprite', () => {
    const image = gridImage(['bw.', 'wb.'], { b: BLACK, w: WHITE })
    expect(gridMeasure(image, slot('a', 3, 2), brief())).toEqual({ halfAlpha: 0, blend: 0, pass: true })
  })

  it('fails an edge with half-transparent pixels', () => {
    const image = gridImage(['b#.'], { b: BLACK, '#': '#00000080' })
    expect(gridMeasure(image, slot('a', 3, 1), brief())).toEqual({ halfAlpha: 1, blend: 0, pass: false })
  })

  it('passes a slot that permits half-transparency', () => {
    const image = gridImage(['b#.'], { b: BLACK, '#': '#00000080' })
    const result = gridMeasure(image, slot('explosion', 3, 1), brief({ halfAlpha: ['explosion'] }))
    expect(result).toEqual({ halfAlpha: 1, blend: 0, pass: true })
  })

  it('counts a blend between two opaque neighbours on a row', () => {
    const image = gridImage(['bgw'], { b: BLACK, g: GREY, w: WHITE })
    expect(gridMeasure(image, slot('a', 3, 1), brief())).toEqual({ halfAlpha: 0, blend: 1, pass: false })
  })

  it('counts a blend between two opaque neighbours on a column', () => {
    const image = gridImage(['b', 'g', 'w'], { b: BLACK, g: GREY, w: WHITE })
    expect(gridMeasure(image, slot('a', 1, 3), brief()).blend).toBe(1)
  })

  it('does not count the same colour with a transparent neighbour', () => {
    const image = gridImage(['bg.'], { b: BLACK, g: GREY })
    expect(gridMeasure(image, slot('a', 3, 1), brief()).blend).toBe(0)
  })

  it('does not count an off-palette colour that is not between its neighbours', () => {
    const image = gridImage(['brb'], { b: BLACK, r: RED })
    expect(gridMeasure(image, slot('a', 3, 1), brief()).blend).toBe(0)
  })

  it('does not count a pixel on the border', () => {
    const image = gridImage(['gw'], { g: GREY, w: WHITE })
    expect(gridMeasure(image, slot('a', 2, 1), brief()).blend).toBe(0)
  })

  it('does not count a palette colour between two neighbours', () => {
    const image = gridImage(['bwb', 'bwb'], { b: BLACK, w: WHITE })
    const palette = { ...brief(), palette: [BLACK, WHITE, GREY] }
    const grey = gridImage(['bgw'], { b: BLACK, g: GREY, w: WHITE })
    expect(gridMeasure(image, slot('a', 3, 2), brief()).blend).toBe(0)
    expect(gridMeasure(grey, slot('a', 3, 1), palette).blend).toBe(0)
  })

  it('permits the blend count only for a slot in permit.blend', () => {
    const image = gridImage(['bgw', 'b#.'], { b: BLACK, g: GREY, w: WHITE, '#': '#00000080' })
    const s = slot('a', 3, 2)
    expect(gridMeasure(image, s, brief({ blend: ['a'] }))).toEqual({ halfAlpha: 1, blend: 1, pass: false })
    const only = gridImage(['bgw'], { b: BLACK, g: GREY, w: WHITE })
    expect(gridMeasure(only, slot('a', 3, 1), brief({ blend: ['a'] }))).toEqual({ halfAlpha: 0, blend: 1, pass: true })
  })

  it('passes a missing slot with null measures', () => {
    expect(gridMeasure(null, slot('a', 1, 1), brief())).toEqual({ halfAlpha: null, blend: null, pass: true })
  })
})

describe('sizeMeasure', () => {
  it('passes when width and height equal the slot', () => {
    expect(sizeMeasure(solidImage(16, 16, BLACK), slot('player-ship', 16, 16), brief())).toEqual({
      width: 16,
      height: 16,
      expected: { width: 16, height: 16 },
      pass: true,
    })
  })

  it('fails a wrong height and gives both sizes', () => {
    expect(sizeMeasure(solidImage(16, 8, BLACK), slot('player-ship', 16, 16), brief())).toEqual({
      width: 16,
      height: 8,
      expected: { width: 16, height: 16 },
      pass: false,
    })
  })

  it('fails a wrong width', () => {
    expect(sizeMeasure(solidImage(8, 16, BLACK), slot('a', 16, 16), brief()).pass).toBe(false)
  })

  it('fails a missing slot and gives the expected size', () => {
    expect(sizeMeasure(null, slot('a', 16, 16), brief())).toEqual({
      width: null,
      height: null,
      expected: { width: 16, height: 16 },
      pass: false,
    })
  })
})
