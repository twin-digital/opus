import { beforeAll, describe, expect, it } from 'vitest'
import { ClaudeMissingError } from './errors.js'
import { readBrief, readManifest } from './inputs.js'
import type { Brief, Slot } from './inputs.js'
import { generateLadder } from './ladder.js'
import type { Ladder } from './ladder.js'
import { fitRating, rateAgainstLadder } from './pairwise.js'
import type { JudgePack } from './pack.js'
import { writePng } from './png.js'
import type { ModelRunner } from './runner.js'
import { renderSheet } from './sheet.js'

const FIXTURES = new URL('../fixtures/', import.meta.url).pathname

const pack: JudgePack = {
  model: 'model-a',
  samples: 5,
  pairRounds: 1,
  floors: { paletteShare: 0.98 },
  thresholds: { outlineLightness: 0.35, outlineCoverage: 0.9, contrast: 0.2, largestShare: 0.95 },
  weights: { palette: 1, grid: 1, size: 1, scale: 1, outline: 1, contrast: 1, silhouette: 1, light: 1 },
}

let slots: Slot[] = []
let brief: Brief
let ladder: Ladder

beforeAll(async () => {
  slots = await readManifest(`${FIXTURES}asset-slots.json`)
  brief = await readBrief(`${FIXTURES}brief.json`, slots)
  ladder = generateLadder(brief, slots)
})

const sheetOf = (level: number) => renderSheet({ images: ladder.levels[level].images, slots, brief })

// A runner that always picks the sheet with the lower level number (the less damaged one).
const byDamage: ModelRunner = ({ images }) => {
  const levels = ladder.levels.map((_, level) => Buffer.from(writePng(sheetOf(level))).toString('base64'))
  const [a, b] = images.map((bytes) => levels.indexOf(Buffer.from(bytes).toString('base64')))
  return Promise.resolve(JSON.stringify({ better: a <= b ? 'a' : 'b' }))
}

const rate = (runner: ModelRunner, level = 0, overrides: Partial<JudgePack> = {}) =>
  rateAgainstLadder({ runner, pack: { ...pack, ...overrides }, brief, sheet: sheetOf(level), ladder, slots })

describe('fitRating', () => {
  it('gives 1500 for all ties with the level 1500 only', () => {
    expect(fitRating([{ anchor: 1500, score: 0.5 }])).toBe(1500)
    expect(
      fitRating([
        { anchor: 1500, score: 0.5 },
        { anchor: 1500, score: 0.5 },
      ]),
    ).toBe(1500)
  })

  it('gives the level for all ties with one level', () => {
    expect(fitRating([{ anchor: 1750, score: 0.5 }])).toBeCloseTo(1750, 1)
  })

  it('clamps to 600 and 2400', () => {
    expect(fitRating([{ anchor: 1500, score: 1 }])).toBe(2400)
    expect(fitRating([{ anchor: 1500, score: 0 }])).toBe(600)
  })

  it('gives a higher rating for more wins', () => {
    const wins = (n: number) => [1000, 1250, 1500, 1750, 2000].map((anchor, i) => ({ anchor, score: i < n ? 1 : 0 }))
    expect(fitRating(wins(4))).toBeGreaterThan(fitRating(wins(2)))
    expect(fitRating(wins(2))).toBeGreaterThan(fitRating(wins(0)))
  })
})

describe('rateAgainstLadder', () => {
  it('rates the top anchor set at 1750 or more when the model picks the less damaged set', async () => {
    const { rating, comparisons } = await rate(byDamage, 0)
    expect(rating).toBeGreaterThanOrEqual(1750)
    expect(comparisons).toHaveLength(5)
    expect(comparisons[0]).toEqual({ level: 0, round: 0, answers: ['a', 'a'], score: 0.5 })
    expect(comparisons[4]).toEqual({ level: 4, round: 0, answers: ['a', 'b'], score: 1 })
  })

  it('rates the bottom anchor set low', async () => {
    const { rating } = await rate(byDamage, 4)
    expect(rating).toBeLessThanOrEqual(1250)
  })

  it('asks each pair two times with the positions exchanged, for each round', async () => {
    const order: string[] = []
    const levels = ladder.levels.map((_, level) => Buffer.from(writePng(sheetOf(level))).toString('base64'))
    const runner: ModelRunner = ({ images, prompt, model }) => {
      expect(model).toBe('model-a')
      expect(prompt).toContain('{"better":"a"}')
      order.push(images.map((bytes) => levels.indexOf(Buffer.from(bytes).toString('base64'))).join(''))
      return Promise.resolve('{"better":"a"}')
    }
    await rate(runner, 2, { pairRounds: 2 })
    expect(order).toEqual([
      '20',
      '02',
      '20',
      '02',
      '21',
      '12',
      '21',
      '12',
      '22',
      '22',
      '22',
      '22',
      '23',
      '32',
      '23',
      '32',
      '24',
      '42',
      '24',
      '42',
    ])
  })

  it('counts two different answers of one pair as a tie', async () => {
    const { comparisons } = await rate(() => Promise.resolve('{"better":"a"}'), 2)
    expect(comparisons.map((c) => c.score)).toEqual([0.5, 0.5, 0.5, 0.5, 0.5])
    expect(comparisons.every((c) => c.answers[0] === 'a' && c.answers[1] === 'a')).toBe(true)
  })

  it('counts an invalid answer as a tie and gives no rating when all are invalid', async () => {
    const { comparisons, rating } = await rate(() => Promise.resolve('no idea'), 2)
    expect(comparisons.every((c) => c.score === 0.5 && c.answers[0] === 'invalid' && c.answers[1] === 'invalid')).toBe(
      true,
    )
    expect(rating).toBeNull()
  })

  it('counts a failed run as an invalid answer and keeps its message', async () => {
    const { comparisons, errors } = await rate(() => Promise.reject(new Error('exit code 3')), 2)
    expect(comparisons[0].answers).toEqual(['invalid', 'invalid'])
    expect(errors).toHaveLength(10)
    expect(errors[0]).toBe('exit code 3')
  })

  it('lets ClaudeMissingError pass', async () => {
    await expect(rate(() => Promise.reject(new ClaudeMissingError('claude: not found')))).rejects.toBeInstanceOf(
      ClaudeMissingError,
    )
  })
})
