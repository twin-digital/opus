// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { checks, type NamedPicture, type Rgba } from '../stages/image-checks.js'
import { loadChecks } from './node.js'

type Pixel = readonly [number, number, number, number]
const CLEAR: Pixel = [0, 0, 0, 0]
const RED: Pixel = [255, 0, 0, 255]

/**
 * A picture from a function of the pixel position.
 */
const make = (width: number, height: number, at: (x: number, y: number) => Pixel = () => CLEAR): Rgba => {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(at(x, y), (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

const named = (...pictures: Rgba[]): NamedPicture[] =>
  pictures.map((picture, index) => ({ name: `picture ${index + 1}`, picture }))

/**
 * A pixel with the colour number `n`.
 */
const colour = (n: number): Pixel => [n, 0, 0, 255]

describe('the verdict', () => {
  it('has an empty reason on a pass', () => {
    expect(checks.size(make(64, 64), { width: 64, height: 64 })).toEqual({
      pass: true,
      reason: '',
      measures: { width: 64, height: 64 },
    })
  })
})

describe('size', () => {
  it('fails a picture of 48 by 48 pixels for 64 by 64', () => {
    expect(checks.size(make(48, 48), { width: 64, height: 64 })).toEqual({
      pass: false,
      reason: 'The picture is 48 x 48 pixels, not 64 x 64.',
      measures: { width: 48, height: 48 },
    })
  })
})

describe('alpha', () => {
  it('fails one half-transparent pixel', () => {
    const verdict = checks.alpha(make(4, 4, (x, y) => (x === 1 && y === 1 ? [0, 0, 0, 128] : CLEAR)))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('1 pixel is not fully transparent or fully opaque.')
    expect(verdict.measures).toEqual({ partial: 1 })
  })

  it('names many pixels in the plural', () => {
    const verdict = checks.alpha(make(4, 4, () => [0, 0, 0, 128]))
    expect(verdict.reason).toBe('16 pixels are not fully transparent or fully opaque.')
  })

  it('passes alpha 0 and 255 by default', () => {
    expect(checks.alpha(make(4, 4, (x) => (x < 2 ? CLEAR : RED))).pass).toBe(true)
  })

  it('with opaque true fails a transparent pixel', () => {
    const verdict = checks.alpha(
      make(4, 4, (x) => (x === 0 ? CLEAR : RED)),
      { opaque: true },
    )
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('4 pixels are not fully opaque.')
    expect(
      checks.alpha(
        make(4, 4, () => RED),
        { opaque: true },
      ).pass,
    ).toBe(true)
  })

  it('with opaque false needs a transparent pixel at each corner', () => {
    expect(
      checks.alpha(
        make(4, 4, (x, y) => (x === 1 && y === 1 ? RED : CLEAR)),
        { opaque: false },
      ).pass,
    ).toBe(true)
    const verdict = checks.alpha(
      make(4, 4, (x, y) => (x === 3 && y === 3 ? RED : CLEAR)),
      { opaque: false },
    )
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('1 of the 4 corner pixels is not transparent.')
    expect(verdict.measures).toEqual({ partial: 0, corners: 1 })
  })
})

describe('palette', () => {
  const colours = (count: number): Rgba => make(count, 1, (x) => colour(x + 1))

  it('fails 30 opaque colours for 24', () => {
    const verdict = checks.palette(colours(30), { colours: 24 })
    expect(verdict.pass).toBe(false)
    expect(verdict.measures.colours).toBe(30)
    expect(verdict.reason).toBe('The picture has 30 colours, more than 24.')
  })

  it('uses 24 colours by default and ignores transparent pixels', () => {
    expect(checks.palette(colours(24)).pass).toBe(true)
    expect(checks.palette(colours(25)).pass).toBe(false)
    expect(checks.palette(make(2, 1, (x) => (x === 0 ? CLEAR : colour(1)))).measures.colours).toBe(1)
  })

  it('counts a half-transparent pixel as opaque', () => {
    expect(checks.palette(make(1, 1, () => [9, 9, 9, 128])).measures.colours).toBe(1)
  })
})

describe('body', () => {
  it('fails two groups of 60 and 40 pixels', () => {
    const verdict = checks.body(
      make(100, 3, (x, y) =>
        y === 0 && x < 60 ? RED
        : y === 2 && x < 40 ? RED
        : CLEAR,
      ),
    )
    expect(verdict.pass).toBe(false)
    expect(verdict.measures.share).toBe(60)
    expect(verdict.reason).toBe('The largest body is 60 percent of the opaque pixels, less than 80.')
  })

  it('passes a largest body of 79.996 percent with a limit of 80', () => {
    const verdict = checks.body(
      make(200, 200, (x, y) =>
        y * 200 + x < 19_999 ? RED
        : y >= 101 && (y - 101) * 200 + x < 5001 ? RED
        : CLEAR,
      ),
    )
    expect(verdict.measures.share).toBe(80)
    expect(verdict.pass).toBe(true)
  })

  it('counts a diagonal touch as one group', () => {
    const verdict = checks.body(
      make(4, 4, (x, y) =>
        x === y && x < 2 ? RED
        : x === 2 && y === 2 ? RED
        : CLEAR,
      ),
    )
    expect(verdict.pass).toBe(true)
    expect(verdict.measures.share).toBe(100)
  })

  it('takes the share setting', () => {
    const picture = make(100, 3, (x, y) =>
      y === 0 && x < 60 ? RED
      : y === 2 && x < 40 ? RED
      : CLEAR,
    )
    expect(checks.body(picture, { share: 60 }).pass).toBe(true)
  })

  it('fails a picture with no opaque pixel', () => {
    const verdict = checks.body(make(4, 4))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('The picture has no opaque pixel.')
    expect(verdict.measures).toEqual({ share: 0, opaque: 0 })
  })

  it('handles a picture of 1024 by 1024 pixels with no recursion', () => {
    const verdict = checks.body(make(1024, 1024, () => RED))
    expect(verdict.pass).toBe(true)
    expect(verdict.measures.share).toBe(100)
  })
})

describe('setPalette', () => {
  it('counts the colours of the set and of each name', () => {
    const one = make(3, 1, (x) => colour(x + 1))
    const two = make(3, 1, (x) => colour(x + 3))
    const verdict = checks.setPalette(named(one, two), { colours: 4 })
    expect(verdict.pass).toBe(false)
    expect(verdict.measures).toEqual({ colours: 5, 'colours.picture 1': 3, 'colours.picture 2': 3 })
    expect(verdict.reason).toBe('The set has 5 colours, more than 4.')
    expect(checks.setPalette(named(one, two), { colours: 5 }).pass).toBe(true)
  })

  it('uses 24 colours by default', () => {
    expect(checks.setPalette(named(make(25, 1, (x) => colour(x + 1)))).pass).toBe(false)
    expect(checks.setPalette(named(make(24, 1, (x) => colour(x + 1)))).pass).toBe(true)
  })
})

describe('pair', () => {
  it('is not a check', () => {
    expect(Object.keys(checks)).not.toContain('pair')
  })
})

describe('series', () => {
  /**
   * 100 opaque pixels in a row of a picture of 100 by 2.
   */
  const first = make(100, 2, (_x, y) => (y === 0 ? RED : CLEAR))
  const keep = (source: Rgba, count: number): Rgba =>
    make(100, 2, (x, y) => (y === 0 && x < count && source.data[(y * 100 + x) * 4 + 3] === 255 ? RED : CLEAR))

  it('passes a series that keeps 64.996 percent with keep2Min 65', () => {
    const big = (count: number): Rgba => make(250, 100, (x, y) => (y * 250 + x < count ? RED : CLEAR))
    const verdict = checks.series(named(big(25_000), big(16_249), big(10_000)), { keep2Min: 65 })
    expect(verdict.measures.keep2).toBe(65)
    expect(verdict.pass).toBe(true)
  })

  it('passes a series with 75 and 40 percent kept', () => {
    const second = keep(first, 75)
    const verdict = checks.series(named(first, second, keep(second, 40)))
    expect(verdict).toEqual({ pass: true, reason: '', measures: { keep2: 75, keep3: 40, new2: 0, new3: 0 } })
  })

  it('fails a new pixel in the third picture and names it', () => {
    const second = keep(first, 75)
    const third = make(100, 2, (x, y) =>
      y === 0 && x < 40 ? RED
      : y === 1 && x === 99 ? RED
      : CLEAR,
    )
    const verdict = checks.series(named(first, second, third))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('picture 3 has 1 opaque pixel that picture 2 has not.')
  })

  it('fails a new pixel in the second picture and a pixel with a different colour', () => {
    const second = make(100, 2, (x, y) =>
      y === 1 && x === 0 ? RED
      : y === 0 && x < 75 ? RED
      : CLEAR,
    )
    expect(checks.series(named(first, second, keep(second, 40))).reason).toBe(
      'picture 2 has 1 opaque pixel that picture 1 has not.',
    )
    const recoloured = make(100, 2, (x, y) =>
      y === 0 && x < 75 ?
        x === 0 ?
          [1, 0, 0, 255]
        : RED
      : CLEAR,
    )
    expect(checks.series(named(first, recoloured, keep(recoloured, 40))).reason).toBe(
      'picture 2 has 1 opaque pixel that picture 1 has not.',
    )
  })

  it('fails a size that differs first', () => {
    const verdict = checks.series(named(first, make(50, 2), make(100, 2)))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('picture 2 is 50 x 2 pixels, not 100 x 2 like picture 1.')
  })

  it('needs three pictures', () => {
    expect(checks.series(named(first, first)).pass).toBe(false)
  })

  it('fails a keep outside the range, with the defaults and with the settings', () => {
    const second = keep(first, 90)
    const verdict = checks.series(named(first, second, keep(second, 40)))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('picture 2 keeps 90 percent of the opaque pixels, not 65 to 85 percent.')
    expect(checks.series(named(first, second, keep(second, 40)), { keep2Max: 90 }).pass).toBe(true)
    const third = keep(keep(first, 75), 20)
    expect(checks.series(named(first, keep(first, 75), third)).reason).toBe(
      'picture 3 keeps 20 percent of the opaque pixels, not 30 to 50 percent.',
    )
    expect(checks.series(named(first, keep(first, 75), third), { keep3Min: 20 }).pass).toBe(true)
    expect(checks.series(named(first, keep(first, 75), keep(first, 60)), { keep3Max: 55 }).pass).toBe(false)
    expect(checks.series(named(first, keep(first, 60), keep(first, 40)), { keep2Min: 60 }).pass).toBe(true)
  })
})

const framesOf = (names: readonly string[], pictures: readonly Rgba[]): NamedPicture[] =>
  pictures.map((picture, index) => ({ name: names[index] ?? `frame ${index + 1}`, picture }))

describe('frames', () => {
  const GREEN: Pixel = [0, 255, 0, 255]
  /**
   * 100 pixels where the first `n` are green and the others red.
   */
  const greens = (n: number): Rgba => make(10, 10, (x, y) => (y * 10 + x < n ? GREEN : RED))
  const NAMES = ['a', 'a-2', 'a-3']

  it('passes steps of 20 percent and records each step', () => {
    const verdict = checks.frames(framesOf(NAMES, [greens(0), greens(20), greens(40)]), { loop: false })
    expect(verdict).toEqual({ pass: true, reason: '', measures: { 'differ.a-2': 20, 'differ.a-3': 20 } })
  })

  it('passes a step of 19.996 percent with differMin 20', () => {
    const wide = (n: number): Rgba => make(3, 1667, (x, y) => (y * 3 + x < n ? GREEN : RED))
    const verdict = checks.frames(framesOf(NAMES, [wide(0), wide(1000), wide(2000)]), { loop: false, differMin: 20 })
    expect(verdict.pass).toBe(true)
    expect(verdict.measures).toEqual({ 'differ.a-2': 20, 'differ.a-3': 20 })
  })

  it('fails a step under differMin and names both frames', () => {
    const verdict = checks.frames(framesOf(NAMES, [greens(0), greens(20), greens(20)]), { loop: false })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('a-3 differs from a-2 in 0 percent of the pixels, not 8 to 25 percent.')
    expect(verdict.measures).toEqual({ 'differ.a-2': 20, 'differ.a-3': 0 })
  })

  it('fails a step over differMax', () => {
    const verdict = checks.frames(framesOf(NAMES, [greens(0), greens(70), greens(90)]), { loop: false })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('a-2 differs from a in 70 percent of the pixels, not 8 to 25 percent.')
  })

  it('passes a value equal to a limit', () => {
    const set = framesOf(NAMES, [greens(0), greens(20), greens(40)])
    expect(checks.frames(set, { loop: false, differMin: 20, differMax: 20 }).pass).toBe(true)
    expect(checks.frames(set, { loop: false, differMin: 21 }).pass).toBe(false)
    expect(checks.frames(set, { loop: false, differMax: 19 }).pass).toBe(false)
  })

  it('with loop true measures the step from the last frame to the first', () => {
    const set = framesOf(NAMES, [greens(0), greens(20), greens(40)])
    const verdict = checks.frames(set, { loop: true, differMax: 60 })
    expect(verdict.pass).toBe(true)
    expect(verdict.measures).toEqual({ 'differ.a': 40, 'differ.a-2': 20, 'differ.a-3': 20 })
    const jump = checks.frames(set, { loop: true, differMax: 30 })
    expect(jump.pass).toBe(false)
    expect(jump.reason).toBe('a differs from a-3 in 40 percent of the pixels, not 8 to 30 percent.')
    expect(checks.frames(set, { loop: false, differMax: 30 }).pass).toBe(true)
  })

  it('fails a frame whose box differs from the first frame by more than the silhouette setting', () => {
    const box = (w: number, h: number): Rgba =>
      make(10, 10, (x, y) => ((x === 0 && y === 0) || (x === w - 1 && y === h - 1) ? GREEN : CLEAR))
    const set = framesOf(NAMES, [box(5, 4), box(5, 4), box(5, 5)])
    expect(checks.frames(set, { loop: false, differMin: 0, differMax: 100 }).pass).toBe(true)
    const verdict = checks.frames(set, { loop: false, differMin: 0, differMax: 100, silhouette: 10 })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('a-3 has a box of 25 pixels, not within 10 percent of the 20 of a.')
    expect(checks.frames(set, { loop: false, differMin: 0, differMax: 100, silhouette: 25 }).pass).toBe(true)
  })

  it('gives the last step its own limit with differMaxLast', () => {
    const set = framesOf(NAMES, [greens(0), greens(20), greens(70)])
    expect(checks.frames(set, { loop: false, differMax: 25 }).pass).toBe(false)
    expect(checks.frames(set, { loop: false, differMax: 25, differMaxLast: 50 }).pass).toBe(true)
    const verdict = checks.frames(set, { loop: false, differMax: 25, differMaxLast: 49 })
    expect(verdict.reason).toBe('a-3 differs from a-2 in 50 percent of the pixels, not 8 to 49 percent.')
    const early = framesOf(NAMES, [greens(0), greens(50), greens(70)])
    expect(checks.frames(early, { loop: false, differMax: 25, differMaxLast: 100 }).pass).toBe(false)
  })

  it('fails frames of two sizes', () => {
    const verdict = checks.frames(framesOf(NAMES, [greens(0), make(5, 5), greens(40)]), { loop: false })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('a-2 is 5 x 5 pixels, not 10 x 10 like a.')
  })
})

describe('growth', () => {
  /**
   * A picture of 50 by 50 pixels with an opaque pixel at each of two corners of a rectangle of `w` by `h`.
   */
  const rectangle = (w: number, h: number): Rgba =>
    make(50, 50, (x, y) => ((x === 5 && y === 5) || (x === 4 + w && y === 4 + h) ? RED : CLEAR))
  const NAMES = ['e', 'e-2', 'e-3', 'e-4']

  it('passes frames that grow and records the areas of the rectangles', () => {
    const verdict = checks.growth(
      framesOf(NAMES, [rectangle(2, 2), rectangle(3, 3), rectangle(4, 4), rectangle(3, 4)]),
      {
        grow: 10,
      },
    )
    expect(verdict).toEqual({
      pass: true,
      reason: '',
      measures: { 'area.e': 4, 'area.e-2': 9, 'area.e-3': 16, 'area.e-4': 12 },
    })
  })

  it('fails a frame with an equal area and names both frames', () => {
    const verdict = checks.growth(framesOf(NAMES, [rectangle(2, 2), rectangle(3, 3), rectangle(3, 3), rectangle(5, 5)]))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('e-3 has an area of 9 pixels, less than 9.9 (the 9 of e-2 plus 10 percent).')
  })

  it('gives area 0 to a frame with no opaque pixel', () => {
    const verdict = checks.growth(framesOf(NAMES, [rectangle(2, 2), make(50, 50), rectangle(4, 4), rectangle(3, 3)]))
    expect(verdict.pass).toBe(false)
    expect(verdict.measures['area.e-2']).toBe(0)
    expect(verdict.reason).toBe('e-2 has an area of 0 pixels, less than 4.4 (the 4 of e plus 10 percent).')
  })

  it('passes a last frame smaller than the third frame with no growth rule', () => {
    const verdict = checks.growth(framesOf(NAMES, [rectangle(2, 2), rectangle(3, 3), rectangle(4, 4), rectangle(4, 3)]))
    expect(verdict.pass).toBe(true)
    expect(verdict.measures['area.e-4']).toBe(12)
  })

  it('fails a last frame that is not smaller than the third frame', () => {
    const same = checks.growth(framesOf(NAMES, [rectangle(2, 2), rectangle(3, 3), rectangle(4, 4), rectangle(4, 4)]))
    expect(same.pass).toBe(false)
    expect(same.reason).toBe('e-4 has an area of 16 pixels, not smaller than the 16 of e-3.')
    const bigger = checks.growth(framesOf(NAMES, [rectangle(2, 2), rectangle(3, 3), rectangle(4, 4), rectangle(5, 5)]))
    expect(bigger.pass).toBe(false)
  })

  it('passes an area equal to the limit and uses the grow setting', () => {
    const set = framesOf(NAMES.slice(0, 2), [rectangle(2, 5), rectangle(11, 1)])
    expect(checks.growth(set, { grow: 10 }).pass).toBe(true)
    expect(checks.growth(set, { grow: 11 }).pass).toBe(false)
  })
})

describe('seams', () => {
  const GREY: Pixel = [192, 192, 192, 255]
  const BLACK: Pixel = [0, 0, 0, 255]
  const tiles = (at: (name: string, x: number, y: number) => Pixel, names = ['floor-base', 'floor-base-2']) =>
    names.map((name) => ({ name, picture: make(4, 4, (x, y) => at(name, x, y)) }))
  const RIGHT = { first: 'floor-base', second: 'floor-base-2', side: 'right' } as const

  it('gives ratio 0 and the count of pairs for tiles of one colour', () => {
    const set = tiles(() => GREY)
    const pairs = [
      RIGHT,
      { ...RIGHT, side: 'below' as const },
      { first: 'floor-base', second: 'floor-base', side: 'right' as const },
    ]
    expect(checks.seams(set, { tile: 4, pairs })).toEqual({ pass: true, reason: '', measures: { ratio: 0, pairs: 3 } })
  })

  it('fails a black right column and names the pair and the side', () => {
    const set = tiles((name, x) => (name === 'floor-base' && x === 3 ? BLACK : GREY))
    const verdict = checks.seams(set, {
      tile: 4,
      pairs: [RIGHT, { first: 'floor-base-2', second: 'floor-base-2', side: 'right' }],
    })
    expect(verdict.pass).toBe(false)
    expect(verdict.measures).toEqual({ ratio: 6, pairs: 2 })
    expect(verdict.reason).toBe(
      'The seam of floor-base and floor-base-2 (right) is 6 times the steps inside the tiles, more than 3.',
    )
  })

  it('measures a below pair with rows', () => {
    const set = tiles((name, _x, y) => (name === 'floor-base' && y === 3 ? BLACK : GREY))
    const below = { ...RIGHT, side: 'below' } as const
    const verdict = checks.seams(set, { tile: 4, pairs: [below] })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe(
      'The seam of floor-base and floor-base-2 (below) is 6 times the steps inside the tiles, more than 3.',
    )
  })

  it('names the first pair of equal ratios', () => {
    const set = tiles(
      (name, x) => (name !== 'floor-base-2' && x === 3 ? BLACK : GREY),
      ['floor-base', 'floor-base-2', 'floor-patch'],
    )
    const other = { first: 'floor-patch', second: 'floor-base-2', side: 'right' } as const
    expect(checks.seams(set, { tile: 4, pairs: [RIGHT, other] }).reason).toContain('floor-base and floor-base-2')
    expect(checks.seams(set, { tile: 4, pairs: [other, RIGHT] }).reason).toContain('floor-patch and floor-base-2')
  })

  it('passes a ratio equal to ratio', () => {
    const set = tiles((name, x) => (name === 'floor-base' && x === 3 ? BLACK : GREY))
    expect(checks.seams(set, { tile: 4, pairs: [RIGHT], ratio: 6 }).pass).toBe(true)
    expect(checks.seams(set, { tile: 4, pairs: [RIGHT], ratio: 5.99 }).pass).toBe(false)
  })

  it('passes a largest ratio that rounds to the limit', () => {
    const edge: Pixel = [196, 204, 192, 255]
    const set = tiles((name, x) => (name === 'floor-base' && x === 3 ? edge : GREY))
    const verdict = checks.seams(set, { tile: 4, pairs: [RIGHT], ratio: 5.33 })
    expect(verdict.measures.ratio).toBe(5.33)
    expect(verdict.pass).toBe(true)
  })

  it('fails a tile of the wrong size', () => {
    const set = [
      { name: 'floor-base', picture: make(4, 4, () => GREY) },
      { name: 'floor-base-2', picture: make(5, 4, () => GREY) },
    ]
    const verdict = checks.seams(set, { tile: 4, pairs: [RIGHT] })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('floor-base-2 is 5 x 4 pixels, not 4 x 4.')
  })
})

describe('contrast', () => {
  const solid = (pixel: Pixel): Rgba => make(2, 2, () => pixel)
  const ground = (name: string, pixel: Pixel): NamedPicture => ({ name, picture: solid(pixel) })
  const BLACK = ground('black', [0, 0, 0, 255])

  /**
   * The lightness of a picture, from its difference to black.
   */
  const lightnessOf = (pixel: Pixel): number =>
    checks.contrast(solid(pixel), [BLACK], { lightness: 0 }).measures['lightness.black'] ?? NaN

  it('measures black 0, white 100, and other colours to two decimals', () => {
    expect(lightnessOf([0, 0, 0, 255])).toBe(0)
    expect(lightnessOf([255, 255, 255, 255])).toBe(100)
    expect(lightnessOf([255, 0, 0, 255])).toBe(62.8)
    expect(lightnessOf([0, 255, 0, 255])).toBe(86.64)
    expect(lightnessOf([0, 0, 255, 255])).toBe(45.2)
    expect(lightnessOf([128, 128, 128, 255])).toBe(59.99)
  })

  it('passes a difference of 14.79 with the default limit of 13.5', () => {
    const verdict = checks.contrast(solid([128, 128, 128, 255]), [ground('blue', [0, 0, 255, 255])])
    expect(verdict.pass).toBe(true)
    expect(verdict.measures.lightness).toBe(14.79)
  })

  it('passes a picture that is far from each ground and records the differences', () => {
    const verdict = checks.contrast(solid([128, 128, 128, 255]), [BLACK, ground('white', [255, 255, 255, 255])])
    expect(verdict).toEqual({
      pass: true,
      reason: '',
      measures: { 'lightness.black': 59.99, 'lightness.white': 40.01, lightness: 40.01 },
    })
  })

  it('fails a picture too near a ground and names it', () => {
    const verdict = checks.contrast(solid([128, 128, 128, 255]), [BLACK, ground('floor-patch', [136, 136, 136, 255])])
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('The picture differs from floor-patch in lightness by 2.69, less than 13.5.')
    expect(verdict.measures.lightness).toBe(2.69)
  })

  it('passes a difference equal to lightness', () => {
    expect(checks.contrast(solid([255, 255, 255, 255]), [BLACK], { lightness: 100 }).pass).toBe(true)
    expect(checks.contrast(solid([255, 255, 255, 255]), [BLACK], { lightness: 100.01 }).pass).toBe(false)
  })

  it('ignores transparent pixels', () => {
    const half = make(2, 1, (x) => (x === 0 ? [255, 255, 255, 255] : [0, 0, 0, 0]))
    expect(checks.contrast(half, [BLACK]).measures['lightness.black']).toBe(100)
  })

  it('fails a picture with no opaque pixel', () => {
    const verdict = checks.contrast(make(2, 2), [BLACK])
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('The picture has no opaque pixel.')
  })
})

describe('coloursOf', () => {
  it('gives the sorted opaque colours as #rrggbb', () => {
    const picture = make(3, 1, (x) =>
      x === 0 ? [255, 0, 16, 255]
      : x === 1 ? [0, 0, 0, 0]
      : [1, 2, 3, 255],
    )
    expect(checks.coloursOf(picture)).toEqual(['#010203', '#ff0010'])
  })
})

describe('sizeSteady', () => {
  /**
   * A picture of 120 by 120 pixels with a shape of `count` opaque pixels in a box of `w` by `h` pixels.
   */
  const shape = (w: number, h: number, count: number): Rgba => {
    let left = count - 2
    return make(120, 120, (x, y) => {
      if (x >= w || y >= h) {
        return CLEAR
      }
      if ((x === 0 && y === 0) || (x === w - 1 && y === h - 1)) {
        return RED
      }
      if (left > 0) {
        left -= 1
        return RED
      }
      return CLEAR
    })
  }
  const NAMES = ['e', 'e-2', 'e-3', 'e-4']
  const frames4 = (...parts: [number, number, number][]): NamedPicture[] =>
    framesOf(
      NAMES,
      parts.map(([w, h, n]) => shape(w, h, n)),
    )

  it('passes the enemy-b data: ratio 1.20 and heights 55 to 59', () => {
    const verdict = checks.sizeSteady(frames4([22, 55, 1200], [20, 59, 1100], [18, 56, 1000], [22, 57, 1150]))
    expect(verdict.pass).toBe(true)
    expect(verdict.reason).toBe('')
    expect(verdict.measures).toMatchObject({ ratio: 1.2, 'opaque.e': 1200, 'height.e-2': 59 })
  })

  it('passes the enemy-c data: ratio 1.22 and heights 56 to 60', () => {
    const verdict = checks.sizeSteady(frames4([22, 56, 1220], [20, 60, 1100], [18, 58, 1000], [22, 57, 1150]))
    expect(verdict.pass).toBe(true)
    expect(verdict.measures.ratio).toBe(1.22)
  })

  it('fails a frame with 935 opaque pixels against 1566 to 1685 and names the frame', () => {
    const verdict = checks.sizeSteady(frames4([45, 61, 1600], [45, 61, 1685], [34, 47, 935], [45, 61, 1566]))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('frame 3: 935 opaque pixels vs 1566-1685 in the others.')
    expect(verdict.measures.ratio).toBe(1.8)
  })

  it('names the frame that is too large', () => {
    const verdict = checks.sizeSteady(frames4([40, 40, 1000], [40, 40, 1000], [40, 40, 1000], [40, 40, 1400]))
    expect(verdict.reason).toBe('frame 4: 1400 opaque pixels vs 1000 in the others.')
  })

  it('passes a ratio of 1.30 and fails 1.31 with the same heights', () => {
    const at = (n: number) => frames4([40, 40, 1000], [40, 40, 1000], [40, 40, n], [40, 40, 1000])
    expect(checks.sizeSteady(at(1300)).pass).toBe(true)
    expect(checks.sizeSteady(at(1310)).pass).toBe(false)
  })

  it('passes a height spread of 10 percent of the largest height and fails a larger one', () => {
    const at = (h: number) => frames4([20, 100, 1000], [20, 100, 1000], [20, h, 1000], [20, 100, 1000])
    expect(checks.sizeSteady(at(90)).pass).toBe(true)
    const verdict = checks.sizeSteady(at(89))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('frame 3: box height 89 pixels vs 100 in the others.')
    expect(verdict.measures.heightSpread).toBe(11)
  })

  it('checks the count before the height', () => {
    const verdict = checks.sizeSteady(frames4([20, 100, 1000], [20, 100, 1000], [20, 50, 500], [20, 100, 1000]))
    expect(verdict.reason).toBe('frame 3: 500 opaque pixels vs 1000 in the others.')
  })

  it('fails a frame with no opaque pixel', () => {
    const empty = frames4([20, 50, 800], [20, 50, 800], [20, 50, 800]).concat({ name: 'e-4', picture: make(120, 120) })
    const verdict = checks.sizeSteady(empty)
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('frame 4: 0 opaque pixels vs 800 in the others.')
  })

  it('reads the settings ratio and height', () => {
    const set = frames4([40, 40, 1000], [40, 40, 1100], [40, 36, 1000], [40, 40, 1000])
    expect(checks.sizeSteady(set, { ratio: 1.05 }).pass).toBe(false)
    expect(checks.sizeSteady(set, { height: 5 }).pass).toBe(false)
    expect(checks.sizeSteady(set, { ratio: 1.1, height: 10 }).pass).toBe(true)
  })

  it('fails frames of two sizes', () => {
    const verdict = checks.sizeSteady(framesOf(NAMES, [make(8, 8), make(9, 8)]))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('e-2 is 9 x 8 pixels, not 8 x 8 like e.')
  })

  it('is in the loaded checks', async () => {
    const loaded = await loadChecks()
    const set = frames4([40, 40, 1000], [40, 40, 1000], [40, 40, 1500], [40, 40, 1000])
    expect(loaded.sizeSteady(set)).toEqual(checks.sizeSteady(set))
  })
})

describe('loadChecks', () => {
  it('gives the same verdicts as the file of the stages', async () => {
    const loaded = await loadChecks()
    const picture = make(30, 1, (x) => colour(x + 1))
    expect(loaded.palette(picture, { colours: 24 })).toEqual(checks.palette(picture, { colours: 24 }))
    expect(loaded.size(picture, { width: 1, height: 1 })).toEqual(checks.size(picture, { width: 1, height: 1 }))
    expect(loaded.coloursOf(picture)).toEqual(checks.coloursOf(picture))
    expect(await loadChecks()).toBe(loaded)
  })
})
