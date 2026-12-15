import { describe, expect, it } from 'vitest'
import { scoreAbsolute, spriteRequestImage, totalS } from './absolute.js'
import type { RubricScore } from './absolute.js'
import { ClaudeMissingError } from './errors.js'
import type { Brief, Slot } from './inputs.js'
import type { JudgePack } from './pack.js'
import type { ModelRunner } from './runner.js'
import type { Image } from './png.js'
import { solidImage } from './test-images.js'

describe('spriteRequestImage', () => {
  const image = (width: number, height: number, pixel: (x: number, y: number) => number[]): Image => {
    const data = new Uint8Array(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        data.set(pixel(x, y), (y * width + x) * 4)
      }
    }
    return { width, height, data }
  }
  const sprite = image(3, 2, (x, y) => ((x + y) % 2 === 0 ? [10 * x, 20, 30 + y, 255] : [9, 9, 9, 0]))
  const background = image(2, 1, (x) => [100 + x, 110, 120, 200])

  it('scales each pixel by 8, keeps an opaque pixel, and fills the rest from the repeated background', () => {
    const result = spriteRequestImage(sprite, background)
    expect([result.width, result.height]).toEqual([24, 16])
    const at = (x: number, y: number) => [...result.data.subarray((y * 24 + x) * 4, (y * 24 + x) * 4 + 4)]
    for (const [x, y] of [
      [0, 0],
      [7, 7],
      [8, 15],
    ] as const) {
      const sx = Math.floor(x / 8)
      const sy = Math.floor(y / 8)
      const from = (sy * 3 + sx) * 4
      expect(at(x, y)).toEqual(
        sprite.data[from + 3] === 255 ?
          [...sprite.data.subarray(from, from + 3), 255]
        : [100 + (sx % 2), 110, 120, 200],
      )
    }
    expect(at(8, 0)).toEqual([100 + 1, 110, 120, 200])
    expect(at(15, 7)).toEqual([100 + 1, 110, 120, 200])
    expect(at(16, 7)).toEqual([20, 20, 30, 255])
    expect(at(15, 15)).toEqual([10, 20, 31, 255])
    expect(at(23, 15)).toEqual([100, 110, 120, 200])
    expect(at(0, 8)).toEqual([100, 110, 120, 200])
  })

  it('leaves a transparent pixel empty when there is no background', () => {
    const result = spriteRequestImage(sprite, undefined)
    expect([...result.data.subarray(8 * 4, 8 * 4 + 4)]).toEqual([0, 0, 0, 0])
    expect([...result.data.subarray((15 * 24 + 23) * 4, (15 * 24 + 23) * 4 + 4)]).toEqual([0, 0, 0, 0])
    expect([...result.data.subarray((7 * 24 + 0) * 4, (7 * 24 + 0) * 4 + 4)]).toEqual([0, 20, 30, 255])
  })
})

const pack: JudgePack = {
  model: 'model-a',
  samples: 5,
  pairRounds: 1,
  floors: { paletteShare: 0.98 },
  thresholds: { outlineLightness: 0.35, outlineCoverage: 0.9, contrast: 0.2, largestShare: 0.95 },
  weights: { palette: 1, grid: 1, size: 1, scale: 1, outline: 1, contrast: 1, silhouette: 1, light: 1 },
}
const brief: Brief = {
  palette: ['#1a1c2c', '#73eff7'],
  pixelScale: 1,
  outline: { rule: 'required' },
  light: 'top-left',
  mood: 'bright and small',
  background: 'bg',
  slots: { a: 'a ship', b: 'a shot', bg: 'stars' },
}
const slots: Slot[] = [
  { name: 'a', width: 4, height: 4, description: '' },
  { name: 'b', width: 4, height: 4, description: '' },
  { name: 'bg', width: 8, height: 8, description: '' },
]
const images = new Map([
  ['a', solidImage(4, 4, '#73eff7')],
  ['b', solidImage(4, 4, '#73eff7')],
  ['bg', solidImage(8, 8, '#1a1c2c')],
])
const sheet = solidImage(16, 16, '#73eff7')

const answer = (n: number) => JSON.stringify({ fit: n, style: n, set: n, form: n, mood: n })

const run = (runner: ModelRunner, overrides: Partial<JudgePack> = {}, seed = 1) =>
  scoreAbsolute({ runner, pack: { ...pack, ...overrides }, rubric: 'RUBRIC', brief, slots, images, sheet, seed })

describe('scoreAbsolute', () => {
  it('gives the mean and the population sd of 5 samples (2, 3, 3, 3, 4)', async () => {
    const values = [2, 3, 3, 3, 4]
    let call = 0
    // one request is the set, and each sprite is one request: 3 requests of 5 samples are not needed here
    const runner: ModelRunner = () => Promise.resolve(answer(values[Math.floor(call++ / 3) % 5] ?? 0))
    const result = await run(runner)
    const score = result.sprites.a as Exclude<RubricScore, 'no-result'>
    expect(score.valid).toBe(5)
    expect(score.criteria.fit.mean).toBe(3)
    expect(score.criteria.fit.sd).toBeCloseTo(0.63, 2)
    expect(score.total).toBe(75)
  })

  it('encodes one PNG for each slot and one for the set, whatever the number of samples', async () => {
    const seen = new Set<Uint8Array>()
    const runner: ModelRunner = ({ images: sent }) => {
      sent.forEach((bytes) => seen.add(bytes))
      return Promise.resolve(answer(2))
    }
    await run(runner, { samples: 5 })
    expect(seen.size).toBe(3)
  })

  it('retries once on garbage and then counts the sample invalid', async () => {
    const calls: string[] = []
    const runner: ModelRunner = ({ prompt }) => {
      calls.push(prompt)
      return Promise.resolve('not json')
    }
    const result = await run(runner, { samples: 3 })
    // 2 sprites and the set, 3 samples, 2 tries each
    expect(calls).toHaveLength(3 * 3 * 2)
    expect(result.sprites.a).toBe('no-result')
    expect(result.set).toBe('no-result')
    expect(Object.keys(result.sprites)).toEqual(['a', 'b'])
  })

  it('accepts the retry, and an object inside other text', async () => {
    let call = 0
    const runner: ModelRunner = () => Promise.resolve(call++ % 2 === 0 ? 'oops' : `Scores: ${answer(2)} done`)
    const result = await run(runner, { samples: 3 })
    expect((result.set as { valid: number }).valid).toBe(3)
  })

  it('rejects an answer with a missing key, a fraction, or a value out of range', async () => {
    const bad = [
      JSON.stringify({ fit: 1, style: 1, set: 1, form: 1 }),
      JSON.stringify({ fit: 1.5, style: 1, set: 1, form: 1, mood: 1 }),
      JSON.stringify({ fit: 5, style: 1, set: 1, form: 1, mood: 1 }),
    ]
    for (const text of bad) {
      const result = await run(() => Promise.resolve(text), { samples: 3 })
      expect(result.set).toBe('no-result')
    }
  })

  it('gives no-result below 3 valid samples, and keeps 3 valid of 5', async () => {
    const make = (validCount: number): ModelRunner => {
      const seen = new Map<string, number>()
      return ({ prompt }) => {
        // one failing runner by sample: the first requests of each prompt are valid
        const n = (seen.get(prompt) ?? 0) + 1
        seen.set(prompt, n)
        return Promise.resolve(n <= validCount ? answer(2) : 'garbage')
      }
    }
    const three = await run(make(3))
    expect((three.set as { valid: number }).valid).toBe(3)
    const two = await run(make(2))
    expect(two.set).toBe('no-result')
  })

  it('counts a failed run as an invalid sample and lists the error', async () => {
    let call = 0
    const runner: ModelRunner = () =>
      call++ === 0 ? Promise.reject(new Error('exit code 1: not logged in')) : Promise.resolve(answer(4))
    const result = await run(runner)
    expect(result.errors).toEqual(['exit code 1: not logged in'])
    const counts = [...Object.values(result.sprites), result.set].map((s) => (s === 'no-result' ? 0 : s.valid))
    expect(counts.sort()).toEqual([4, 5, 5])
  })

  it('lets ClaudeMissingError through', async () => {
    const runner: ModelRunner = () => Promise.reject(new ClaudeMissingError('no claude'))
    await expect(run(runner)).rejects.toBeInstanceOf(ClaudeMissingError)
  })

  it('gives the same request order for the same seed, and another for another seed', async () => {
    const order = async (seed: number) => {
      const names: string[] = []
      const runner: ModelRunner = ({ prompt }) => {
        names.push(/Slot words: (.*)/.exec(prompt)?.[1] ?? 'set')
        return Promise.resolve(answer(2))
      }
      const slotsMany: Slot[] = 'abcdefgh'.split('').map((name) => ({ name, width: 4, height: 4, description: '' }))
      const imagesMany = new Map(slotsMany.map((slot) => [slot.name, solidImage(4, 4, '#73eff7')]))
      await scoreAbsolute({
        runner,
        pack: { ...pack, samples: 1 },
        rubric: 'R',
        brief: {
          ...brief,
          background: 'none',
          slots: Object.fromEntries(slotsMany.map((s) => [s.name, `w-${s.name}`])),
        },
        slots: slotsMany,
        images: imagesMany,
        sheet,
        seed,
      })
      return names
    }
    expect(await order(1)).toEqual(await order(1))
    expect(await order(1)).not.toEqual(await order(2))
  })

  it('names the rubric, the mood, the palette, the light, and the words in the prompt, and the image file', async () => {
    let prompt = ''
    await run(({ prompt: p }) => ((prompt = p), Promise.resolve(answer(1))), { samples: 1 })
    expect(prompt).toContain('RUBRIC')
    expect(prompt).toContain('Mood: bright and small')
    expect(prompt).toContain('Palette: #1a1c2c, #73eff7')
    expect(prompt).toContain('Light: top-left')
    expect(prompt).toContain('a.png')
  })
})

describe('totalS', () => {
  const score = (total: number): RubricScore => ({
    criteria: Object.fromEntries(
      ['fit', 'style', 'set', 'form', 'mood'].map((key) => [key, { mean: total / 25, sd: 0 }]),
    ) as never,
    total,
    valid: 5,
  })

  it('is the mean of the totals, and ignores a no-result', () => {
    expect(totalS({ sprites: { a: score(50), b: 'no-result' }, set: score(70), seed: 1, errors: [] })).toBe(60)
  })

  it('is null when nothing has a result', () => {
    expect(totalS({ sprites: { a: 'no-result' }, set: 'no-result', seed: 1, errors: [] })).toBeNull()
  })
})
