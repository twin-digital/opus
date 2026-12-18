// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { checks, type NamedPicture, type Rgba } from '../stages/image-checks.js'
import { loadChecks } from './node.js'

type Pixel = readonly [number, number, number, number]
const CLEAR: Pixel = [0, 0, 0, 0]
const GREY: Pixel = [90, 90, 90, 255]
const WHITE: Pixel = [255, 255, 255, 255]

const make = (width: number, height: number, at: (x: number, y: number) => Pixel): Rgba => {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(at(x, y), (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

/**
 * A grey shape of 32 by 32 pixels with `line` drawn over it.
 */
const shape = (line: (x: number, y: number) => boolean = () => false): Rgba =>
  make(32, 32, (x, y) => (line(x, y) ? WHITE : GREY))

const named = (...pictures: Rgba[]): NamedPicture[] =>
  pictures.map((picture, index) => ({ name: `frame ${index + 1}`, picture }))

describe('artifacts.lines of a picture', () => {
  it('passes a picture with no line', () => {
    expect(checks.lines(shape())).toEqual({ pass: true, reason: '', measures: { runs: 0 } })
  })

  it('fails a thin horizontal line and names the row', () => {
    const verdict = checks.lines(shape((x, y) => y === 12 && x >= 4 && x < 20))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toContain('row 12')
    expect(verdict.measures).toEqual({ runs: 1 })
  })

  it('fails a thin vertical line and names the column', () => {
    const verdict = checks.lines(shape((x, y) => x === 7 && y >= 2 && y < 12))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toContain('column 7')
  })

  it('fails a line of 2 pixels thickness', () => {
    const verdict = checks.lines(shape((x, y) => (y === 12 || y === 13) && x >= 4 && x < 20))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toContain('rows 12 to 13')
  })

  it('fails a transparent line across the shape, also when its sides differ', () => {
    const cut = make(32, 32, (x, y) =>
      y === 12 && x >= 4 && x < 20 ? CLEAR
      : y < 12 ? GREY
      : [20, 20, 20, 255],
    )
    const verdict = checks.lines(cut)
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toContain('row 12')
  })

  it('passes the transparent area at the edge of the shape', () => {
    const gap = make(32, 32, (x, y) => (y <= 12 ? CLEAR : GREY))
    expect(checks.lines(gap).pass).toBe(true)
  })

  it('passes a line of 3 pixels thickness', () => {
    expect(checks.lines(shape((x, y) => y >= 12 && y < 15 && x >= 4 && x < 20)).pass).toBe(true)
  })

  it('passes a line of 7 pixels length', () => {
    expect(checks.lines(shape((x, y) => y === 12 && x >= 4 && x < 11)).pass).toBe(true)
  })

  it('fails a line of 8 pixels length', () => {
    expect(checks.lines(shape((x, y) => y === 12 && x >= 4 && x < 12)).pass).toBe(false)
  })

  it('passes a line that is not brighter than its sides by more than the step', () => {
    const faint = make(32, 32, (x, y) => (y === 12 ? [100, 100, 100, 255] : GREY))
    expect(checks.lines(faint).pass).toBe(true)
  })

  it('passes a stripe whose sides differ from each other', () => {
    const edge = make(32, 32, (x, y) =>
      y < 12 ? GREY
      : y === 12 ? WHITE
      : [20, 20, 20, 255],
    )
    expect(checks.lines(edge).pass).toBe(true)
  })

  it('passes the edge of the shape', () => {
    const edge = make(32, 32, (x, y) =>
      y === 0 ? WHITE
      : y < 31 ? GREY
      : CLEAR,
    )
    expect(checks.lines(edge).pass).toBe(true)
  })

  it('passes a picture with no opaque pixel', () => {
    expect(checks.lines(make(8, 8, () => CLEAR)).pass).toBe(true)
  })

  it('takes the least length from the share of the width of the shape', () => {
    const big = (length: number) => make(64, 64, (x, y) => (y === 30 && x >= 4 && x < 4 + length ? WHITE : GREY))
    expect(checks.lines(big(12)).pass).toBe(true)
    expect(checks.lines(big(13)).pass).toBe(false)
    expect(checks.lines(big(12), { share: 10 }).pass).toBe(false)
  })

  it('takes the least length of a vertical run from the height of the shape', () => {
    const tall = (length: number) => make(32, 64, (x, y) => (x === 10 && y >= 4 && y < 4 + length ? WHITE : GREY))
    expect(checks.lines(tall(12)).pass).toBe(true)
    expect(checks.lines(tall(13)).pass).toBe(false)
  })

  it('takes the least run of the settings', () => {
    expect(
      checks.lines(
        shape((x, y) => y === 12 && x >= 4 && x < 12),
        { minRun: 9 },
      ).pass,
    ).toBe(true)
  })
})

describe('artifacts.lines of an animation', () => {
  const line = (x: number, y: number): boolean => y === 20 && x >= 2 && x < 14

  it('fails a frame that differs from frame 1 only by a line', () => {
    const verdict = checks.linesFrames(named(shape(), shape(line)))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toContain('frame 2')
    expect(verdict.reason).toContain('row 20')
  })

  it('passes a frame that differs from frame 1 by a shape change as well', () => {
    const moved = make(32, 32, (x, y) =>
      x < 3 ? CLEAR
      : line(x, y) ? WHITE
      : GREY,
    )
    expect(checks.linesFrames(named(shape(), moved)).pass).toBe(true)
  })

  it('passes a frame that equals frame 1', () => {
    expect(checks.linesFrames(named(shape(), shape())).pass).toBe(true)
  })

  it('passes frames of different sizes', () => {
    expect(
      checks.linesFrames(
        named(
          shape(),
          make(16, 16, () => GREY),
        ),
      ).pass,
    ).toBe(true)
  })
})

describe('loadChecks', () => {
  it('has the checks of the lines gate', async () => {
    const loaded = await loadChecks()
    expect(loaded.lines(shape()).pass).toBe(true)
    expect(loaded.linesFrames(named(shape(), shape())).pass).toBe(true)
  })
})
