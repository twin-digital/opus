import { describe, expect, it } from 'vitest'
import type { Brief, Slot } from './inputs.js'
import { measure } from './measure.js'
import type { JudgePack } from './pack.js'
import type { Image } from './png.js'
import { gridImage, solidImage } from './test-images.js'

const DARK = '#1a1c2c'
const LIGHT = '#f4f4f4'
const pack: JudgePack = {
  model: 'm',
  samples: 1,
  pairRounds: 1,
  floors: { paletteShare: 0.98 },
  thresholds: { outlineLightness: 0.35, outlineCoverage: 0.9, contrast: 0.2, largestShare: 0.95 },
  weights: { palette: 1, grid: 1, size: 1, scale: 1, outline: 1, contrast: 1, silhouette: 1, light: 1 },
}
const brief: Brief = {
  palette: [DARK, LIGHT],
  pixelScale: 1,
  outline: { rule: 'required' },
  light: 'top-left',
  mood: 'calm',
  background: 'bg',
  slots: {},
}
const slot = (name: string, width = 5, height = 5): Slot => ({ name, width, height, description: name })
const slots = [slot('a'), slot('b'), slot('bg', 4, 4)]
const colours = { d: DARK, l: LIGHT }

// outlined sprite with the highlight at the top-left
const good = (): Image => gridImage(['ddddd', 'dllld', 'dllld', 'dllld', 'ddddd'], colours)
const run = (images: Map<string, Image>, missing: string[] = [], over: Partial<JudgePack> = {}, s = slots) =>
  measure({ images, missing, slots: s, brief, pack: { ...pack, ...over } })

describe('measure', () => {
  const images = () =>
    new Map<string, Image>([
      ['a', good()],
      ['b', good()],
      ['bg', solidImage(4, 4, DARK)],
    ])

  it('lists the slots in manifest order with the sprite measures', () => {
    const result = run(images())
    expect(result.slots.map((s) => s.name)).toEqual(['a', 'b', 'bg'])
    expect(result.slots[0]).toMatchObject({
      name: 'a',
      missing: false,
      floors: { palette: true, grid: true, size: true },
      palette: { share: 1, offPalette: 0 },
      grid: { halfAlpha: 0, blend: 0 },
      size: { width: 5, height: 5, expected: { width: 5, height: 5 } },
      scale: 1,
      outline: { coverage: 1, mode: DARK, match: true },
      contrast: { pass: true },
      silhouette: { oneShape: true },
    })
    expect(result.floors).toEqual({ pass: true, failed: {} })
    expect(result.set.sameScale).toBe(1)
    expect(result.set.sameColour).toBe(1)
  })

  it('gives the background slot null for each sprite measure but keeps its floors and scale', () => {
    const bg = run(images()).slots[2]
    expect(bg).toMatchObject({ outline: null, contrast: null, silhouette: null, light: null, scale: 1 })
    expect(bg.palette).not.toBeNull()
  })

  it('gives contrast null with no background image', () => {
    const map = images()
    map.delete('bg')
    const result = run(map, ['bg'])
    expect(result.slots[0]?.contrast).toBeNull()
  })

  it('gives a missing slot a size failure and null measures', () => {
    const map = images()
    map.delete('b')
    const result = run(map, ['b'])
    expect(result.slots[1]).toMatchObject({
      missing: true,
      floors: { palette: true, grid: true, size: false },
      palette: null,
      grid: null,
      scale: null,
      outline: null,
      contrast: null,
      silhouette: null,
      light: null,
    })
    expect(result.floors).toEqual({ pass: false, failed: { size: ['b'] } })
  })

  it('names each failed floor with its slots', () => {
    const map = images()
    map.set('a', solidImage(5, 5, '#ff0000'))
    map.set('b', solidImage(6, 5, DARK))
    const result = run(map)
    expect(result.floors).toEqual({ pass: false, failed: { palette: ['a'], size: ['b'] } })
  })

  it('gives h 100 when every sub-score passes and the set has no spread', () => {
    const result = run(images(), [], { weights: { ...pack.weights, light: 0 } })
    expect(result.h).toBe(100)
  })

  it('scores a missing sprite 0 for every h part', () => {
    const map = images()
    map.delete('b')
    const result = run(map, ['b'], { weights: { ...pack.weights, light: 0 } })
    expect(result.h).toBe(50)
  })

  it('counts flat light as a pass', () => {
    const flat = gridImage(['ddddd', 'dllld', 'dllld', 'dllld', 'ddddd'], colours)
    const map = images()
    map.set('a', flat)
    expect(run(map).slots[0]?.light).toBe('flat')
  })

  it('weights the sub-scores and lowers h with the spread', () => {
    const map = images()
    map.set(
      'b',
      gridImage(
        ['ddddd', 'dllld', 'dllld', 'dllld', 'ddddd'].map((r) => r.replaceAll('l', 'd')),
        colours,
      ),
    )
    const result = run(map, [], { weights: { ...pack.weights, light: 0 } })
    expect(result.set.spread.mean).toBeGreaterThan(0)
    expect(result.h).toBeLessThan(100)
  })

  it('uses the weights of the pack argument', () => {
    const map = images()
    map.set('a', solidImage(5, 5, '#ff0000'))
    map.set('b', solidImage(5, 5, '#ff0000'))
    const only = (key: keyof JudgePack['weights']) => ({
      weights: { palette: 0, grid: 0, size: 0, scale: 0, outline: 0, contrast: 0, silhouette: 0, light: 0, [key]: 1 },
    })
    expect(run(map, [], only('size')).h).toBeGreaterThan(0)
    expect(run(map, [], only('palette')).h).toBe(0)
  })

  it('gives equal bytes for two calls on copies of one input', () => {
    const copy = () => new Map([...images()].map(([k, v]) => [k, { ...v, data: new Uint8Array(v.data) }]))
    expect(JSON.stringify(run(copy()))).toBe(JSON.stringify(run(copy())))
  })

  it('rounds numbers to 4 decimals and writes keys in a fixed order', () => {
    const result = run(images())
    expect(Object.keys(result)).toEqual(['slots', 'set', 'floors', 'h'])
    expect(Object.keys(result.slots[0] ?? {})).toEqual([
      'name',
      'missing',
      'floors',
      'palette',
      'grid',
      'size',
      'scale',
      'outline',
      'contrast',
      'silhouette',
      'light',
    ])
    expect(Object.keys(result.set.spread)).toEqual(['colours', 'meanL', 'coverage', 'fill', 'contrast', 'mean'])
  })
})
