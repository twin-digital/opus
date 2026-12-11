import { describe, expect, it } from 'vitest'
import { judgeVersion, loadPack } from './pack.js'
import type { JudgePack } from './pack.js'
import { PART_H_VERSION } from './version.js'

const pack: JudgePack = {
  model: 'model-a',
  samples: 5,
  pairRounds: 1,
  floors: { paletteShare: 0.98 },
  thresholds: { outlineLightness: 0.35, outlineCoverage: 0.9, contrast: 0.2, largestShare: 0.95 },
  weights: { palette: 1, grid: 1, size: 1, scale: 1, outline: 1, contrast: 1, silhouette: 1, light: 1 },
}

describe('judgeVersion', () => {
  it('has the form h<version>-<12 hex characters>', () => {
    expect(judgeVersion(pack, 'rubric')).toMatch(new RegExp(`^h${PART_H_VERSION}-[0-9a-f]{12}$`))
  })

  it('is equal for equal input, also when the keys come in another order', () => {
    const reordered: JudgePack = {
      weights: { ...pack.weights },
      thresholds: { largestShare: 0.95, contrast: 0.2, outlineCoverage: 0.9, outlineLightness: 0.35 },
      floors: { ...pack.floors },
      pairRounds: 1,
      samples: 5,
      model: 'model-a',
    }
    expect(judgeVersion(reordered, 'rubric')).toBe(judgeVersion(pack, 'rubric'))
  })

  it('changes when the model ID changes', () => {
    expect(judgeVersion({ ...pack, model: 'model-b' }, 'rubric')).not.toBe(judgeVersion(pack, 'rubric'))
  })

  it('changes when a threshold changes', () => {
    const other = { ...pack, thresholds: { ...pack.thresholds, contrast: 0.25 } }
    expect(judgeVersion(other, 'rubric')).not.toBe(judgeVersion(pack, 'rubric'))
  })

  it('changes when the rubric text changes', () => {
    expect(judgeVersion(pack, 'rubric two')).not.toBe(judgeVersion(pack, 'rubric'))
  })
})

describe('loadPack', () => {
  it('reads the pack and the rubric of the package', async () => {
    const loaded = await loadPack()
    expect(loaded.pack.samples).toBe(5)
    expect(loaded.pack.pairRounds).toBe(1)
    expect(loaded.pack.floors.paletteShare).toBe(0.98)
    expect(loaded.pack.model).not.toBe('')
    for (const criterion of ['fit', 'style', 'set', 'form', 'mood']) {
      expect(loaded.rubric).toContain(criterion)
    }
    expect(loaded.judgeVersion).toBe(judgeVersion(loaded.pack, loaded.rubric))
  })
})
