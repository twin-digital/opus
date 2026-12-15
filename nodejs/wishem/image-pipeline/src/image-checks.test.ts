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

describe('margin', () => {
  /**
   * 20 by 20 with a body of 196 pixels (49 percent).
   */
  const body = (extra: (x: number, y: number) => boolean = () => false): Rgba =>
    make(20, 20, (x, y) => ((x >= 3 && x <= 16 && y >= 3 && y <= 16) || extra(x, y) ? RED : CLEAR))

  it('fails an opaque pixel at the top edge', () => {
    const verdict = checks.margin(body((x, y) => x === 10 && y === 0))
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('1 pixel in the margin of 1 pixel is not transparent.')
    expect(verdict.measures).toEqual({ marginPixels: 1, fill: 49.25 })
  })

  it('passes a clear margin and a fill between 25 and 90 percent', () => {
    const verdict = checks.margin(body())
    expect(verdict).toEqual({ pass: true, reason: '', measures: { marginPixels: 0, fill: 49 } })
  })

  it('takes the width of the margin', () => {
    expect(
      checks.margin(
        body((x, y) => x === 2 && y === 10),
        { margin: 2 },
      ).pass,
    ).toBe(true)
    expect(
      checks.margin(
        body((x, y) => x === 1 && y === 10),
        { margin: 2 },
      ).pass,
    ).toBe(false)
  })

  it('fails a fill below min and above max', () => {
    const low = checks.margin(make(10, 10, (x, y) => (x > 0 && x < 3 && y > 0 && y < 3 ? RED : CLEAR)))
    expect(low.pass).toBe(false)
    expect(low.reason).toBe('The opaque pixels are 4 percent of the picture, not 25 to 90 percent.')
    expect(checks.margin(make(10, 10, (x, y) => (x > 0 && x < 9 && y > 0 && y < 9 ? RED : CLEAR))).pass).toBe(true)
    expect(
      checks.margin(
        make(10, 10, (x, y) => (x > 0 && x < 9 && y > 0 && y < 9 ? RED : CLEAR)),
        { max: 50 },
      ).pass,
    ).toBe(false)
    expect(checks.margin(body(), { min: 50 }).pass).toBe(false)
  })

  it('compares the limit with the unrounded value', () => {
    const third = make(3, 1, (x) => (x === 0 ? RED : CLEAR))
    expect(checks.margin(third, { margin: 0, min: 33.333 })).toMatchObject({ pass: true, measures: { fill: 33.33 } })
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
  const GREEN: Pixel = [0, 255, 0, 255]
  const base = make(64, 64, (x) => (x < 32 ? RED : GREEN))
  /**
   * The first `n` pixels have the other colour.
   */
  const changed = (n: number): Rgba =>
    make(64, 64, (x, y) =>
      y * 64 + x < n ?
        x < 32 ?
          GREEN
        : RED
      : x < 32 ? RED
      : GREEN,
    )

  it('fails two pictures that differ in 200 pixels', () => {
    const verdict = checks.pair(named(base, changed(200)))
    expect(verdict.pass).toBe(false)
    expect(verdict.measures.differ).toBe(4.88)
    expect(verdict.reason).toBe('The two pictures differ in 4.88 percent of the pixels, less than 8.')
  })

  it('needs two pictures of the same size', () => {
    expect(checks.pair(named(base)).pass).toBe(false)
    expect(
      checks.pair(
        named(
          base,
          make(32, 32, () => RED),
        ),
      ).reason,
    ).toBe('picture 2 is 32 x 32 pixels, not 64 x 64 like picture 1.')
  })

  it('needs the same set of colours', () => {
    const verdict = checks.pair(
      named(
        base,
        make(64, 64, (x) => (x < 32 ? [0, 0, 255, 255] : GREEN)),
      ),
    )
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('The two pictures have different colours.')
  })

  it('counts a change of the alpha alone, and passes the limit itself', () => {
    const one = make(10, 10, () => RED)
    const two = make(10, 10, (x, y) => (x === 0 && y < 8 ? [255, 0, 0, 100] : RED))
    const verdict = checks.pair(named(one, two))
    expect(verdict.measures.differ).toBe(8)
    expect(verdict.pass).toBe(true)
    expect(checks.pair(named(one, one)).measures.differ).toBe(0)
  })

  it('takes the differ setting', () => {
    expect(checks.pair(named(base, changed(200)), { differ: 4 }).pass).toBe(true)
  })
})

describe('series', () => {
  /**
   * 100 opaque pixels in a row of a picture of 100 by 2.
   */
  const first = make(100, 2, (_x, y) => (y === 0 ? RED : CLEAR))
  const keep = (source: Rgba, count: number): Rgba =>
    make(100, 2, (x, y) => (y === 0 && x < count && source.data[(y * 100 + x) * 4 + 3] === 255 ? RED : CLEAR))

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
