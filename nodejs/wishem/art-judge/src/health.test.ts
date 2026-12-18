import { beforeAll, describe, expect, it } from 'vitest'
import { CRITERIA, spriteRequestImage } from './absolute.js'
import { PairwiseFailedError, kendallTau, runHealth } from './health.js'
import { readBrief, readManifest } from './inputs.js'
import type { Brief, Slot } from './inputs.js'
import { generateLadder } from './ladder.js'
import type { Ladder } from './ladder.js'
import type { JudgePack } from './pack.js'
import { writePng } from './png.js'
import type { ModelRunner } from './runner.js'
import { renderSheet } from './sheet.js'

const FIXTURES = new URL('../fixtures/', import.meta.url).pathname

const pack: JudgePack = {
  model: 'model-a',
  samples: 3,
  pairRounds: 1,
  floors: { paletteShare: 0.98 },
  thresholds: { outlineLightness: 0.35, outlineCoverage: 0.9, contrast: 0.2, largestShare: 0.95 },
  weights: { palette: 1, grid: 1, size: 1, scale: 1, outline: 1, contrast: 1, silhouette: 1, light: 1 },
}

describe('kendallTau', () => {
  it('is 1 for equal orders and -1 for reversed orders', () => {
    expect(kendallTau([1, 2, 3, 4], [10, 20, 30, 40])).toBe(1)
    expect(kendallTau([4, 3, 2, 1], [10, 20, 30, 40])).toBe(-1)
  })

  it('counts a tie of two levels as 0 (tau-b)', () => {
    expect(kendallTau([1, 2, 2], [1, 2, 3])).toBeCloseTo(2 / Math.sqrt(6), 10)
    expect(kendallTau([5, 5, 5], [1, 2, 3])).toBe(0)
  })
})

let slots: Slot[] = []
let brief: Brief
let ladder: Ladder

beforeAll(async () => {
  slots = await readManifest(`${FIXTURES}asset-slots.json`)
  brief = await readBrief(`${FIXTURES}brief.json`, slots)
  ladder = generateLadder(brief, slots)
})

const key = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')

// A runner that orders by damage. The score of a set request varies with the run, and the answer of an equal pair varies with a counter.
const damageRunner = (): ModelRunner => {
  const known = new Map<string, { level: number; kind: 'set' | 'sprite' }>()
  for (const { level, images } of ladder.levels) {
    known.set(key(writePng(renderSheet({ images, slots, brief }))), { level, kind: 'set' })
    for (const slot of slots.filter((s) => s.name !== brief.background)) {
      const request = spriteRequestImage(images.get(slot.name)!, images.get(brief.background))
      known.set(key(writePng(request)), { level, kind: 'sprite' })
    }
  }
  let setCalls = 0
  let equalCalls = 0
  return ({ prompt, images }) => {
    const hits = images.map((bytes) => known.get(key(bytes)))
    if (prompt.includes('"better"')) {
      const [a, b] = hits.map((hit) => hit?.level ?? 0)
      if (a === b) {
        return Promise.resolve(JSON.stringify({ better: equalCalls++ % 5 < 2 ? 'a' : 'b' }))
      }
      return Promise.resolve(JSON.stringify({ better: a < b ? 'a' : 'b' }))
    }
    const hit = hits[0]!
    const base = 3 - hit.level / 2
    const value = hit.kind === 'set' ? base - (Math.floor(setCalls++ / pack.samples) % 2) : base
    return Promise.resolve(JSON.stringify(Object.fromEntries(CRITERIA.map((name) => [name, value]))))
  }
}

const health = () =>
  runHealth({
    runner: damageRunner(),
    pack,
    rubric: 'rubric',
    brief,
    slots,
    ladder,
    levels: [0, 2, 4],
    repeats: 2,
    judgeVersion: 'h2-test',
  })

// The test takes 6 s locally and up to 23 s on a CI runner under load.
const HEAVY_TEST_LIMIT = 90_000

describe('runHealth', () => {
  it('throws PairwiseFailedError when a level has no valid pairwise answer', async () => {
    const pairGarbage: ModelRunner = ({ prompt }) =>
      Promise.resolve(
        prompt.includes('"better"') ? 'not json' : (
          JSON.stringify(Object.fromEntries(CRITERIA.map((name) => [name, 3])))
        ),
      )
    const failure = runHealth({
      runner: pairGarbage,
      pack,
      rubric: 'rubric',
      brief,
      slots,
      ladder,
      levels: [0],
      repeats: 1,
      judgeVersion: 'h2-test',
    })
    await expect(failure).rejects.toBeInstanceOf(PairwiseFailedError)
    await expect(failure).rejects.toThrow('level 0, repeat 1')
  })

  it(
    'gives the spread of each level, a rank stability of 1, and the smallest differences of D12',
    async () => {
      const result = await health()
      expect(result.judgeVersion).toBe('h2-test')
      expect(result.repeats).toBe(2)
      expect(result.levels.map((level) => level.level)).toEqual([0, 2, 4])
      expect(result.rankStability).toBe(1)
      expect(result.hSpread).toBe(0)
      // The set total of each level is one level lower in one of the two repeats: 0.7143 on the S total.
      expect(result.levels[0]?.s).toEqual({ mean: 74.6429, sd: 0.3571 })
      expect(result.levels.map((level) => level.s.sd)).toEqual([0.3571, 0.3572, 0.3572])
      expect(result.levels[0].s.mean).toBeGreaterThan(result.levels[1].s.mean)
      expect(result.levels[1].s.mean).toBeGreaterThan(result.levels[2].s.mean)
      expect(result.minDiff).toBe(0.7143)
      const pooled = Math.sqrt(result.levels.reduce((sum, level) => sum + level.rating.sd ** 2, 0) / 3)
      expect(pooled).toBeGreaterThan(0)
      expect(result.ratingMinDiff).toBeCloseTo(2 * pooled, 3)
    },
    HEAVY_TEST_LIMIT,
  )

  it(
    'gives a rank stability of 0 when the model scores each level equal',
    async () => {
      const flat: ModelRunner = ({ prompt }) =>
        Promise.resolve(
          prompt.includes('"better"') ? '{"better":"a"}' : (
            JSON.stringify(Object.fromEntries(CRITERIA.map((name) => [name, 2])))
          ),
        )
      const result = await runHealth({
        runner: flat,
        pack,
        rubric: 'rubric',
        brief,
        slots,
        ladder,
        levels: [0, 2, 4],
        repeats: 2,
        judgeVersion: 'h2-test',
      })
      expect(result.rankStability).toBe(0)
      expect(result.minDiff).toBe(0)
    },
    HEAVY_TEST_LIMIT,
  )
})
