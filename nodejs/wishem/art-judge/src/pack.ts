import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PART_H_VERSION } from './version.js'

export interface JudgePack {
  model: string
  samples: number
  pairRounds: number
  floors: { paletteShare: number }
  thresholds: { outlineLightness: number; outlineCoverage: number; contrast: number; largestShare: number }
  weights: Record<'palette' | 'grid' | 'size' | 'scale' | 'outline' | 'contrast' | 'silhouette' | 'light', number>
}

// The same value gives the same text, whatever the order of the keys.
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).sort(([a], [b]) =>
      a < b ? -1
      : a > b ? 1
      : 0,
    )
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * The judge version: `h<PART_H_VERSION>-` and the first 12 hex characters of the sha256 of the pack and the rubric.
 */
export const judgeVersion = (pack: JudgePack, rubric: string): string =>
  `h${PART_H_VERSION}-${createHash('sha256').update(canonical({ pack, rubric })).digest('hex').slice(0, 12)}`

const JUDGE = new URL('../judge/', import.meta.url)

/**
 * Reads `judge/judge.json` and `judge/rubric.md` of the package, and gives the judge version.
 */
export const loadPack = async (): Promise<{ pack: JudgePack; rubric: string; judgeVersion: string }> => {
  const pack = JSON.parse(await readFile(new URL('judge.json', JUDGE), 'utf8')) as JudgePack
  const rubric = await readFile(new URL('rubric.md', JUDGE), 'utf8')
  return { pack, rubric, judgeVersion: judgeVersion(pack, rubric) }
}
