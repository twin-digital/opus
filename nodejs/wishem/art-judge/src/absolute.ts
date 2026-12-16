import { ClaudeMissingError } from './errors.js'
import type { Brief, Slot } from './inputs.js'
import type { JudgePack } from './pack.js'
import { writePng } from './png.js'
import type { Image } from './png.js'
import { round4 } from './round.js'
import type { ModelRunner } from './runner.js'

export const CRITERIA = ['fit', 'style', 'set', 'form', 'mood'] as const
export type CriterionName = (typeof CRITERIA)[number]

export interface Criterion {
  mean: number
  sd: number
}
export type RubricScore = { criteria: Record<CriterionName, Criterion>; total: number; valid: number } | 'no-result'

export interface PartS {
  sprites: Record<string, RubricScore>
  set: RubricScore
  seed: number
  errors: string[]
}

const SPRITE_FACTOR = 8
const MIN_VALID = 3
const MAX_SCORE = 4
const TOTAL_FACTOR = 25

// A seeded random number generator (mulberry32).
const random = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const shuffle = <T>(items: readonly T[], next: () => number): T[] => {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    const swap = result[i]
    result[i] = result[j]
    result[j] = swap
  }
  return result
}

/**
 * The image of a sprite request: the sprite on the top-left of the background, upscaled by 8 with nearest neighbour.
 */
export const spriteRequestImage = (sprite: Image, background: Image | undefined): Image => {
  const factor = SPRITE_FACTOR
  const width = sprite.width * factor
  const height = sprite.height * factor
  const data = new Uint8Array(width * height * 4)
  const rowBytes = width * 4
  for (let sy = 0; sy < sprite.height; sy++) {
    const first = sy * factor * rowBytes
    for (let sx = 0; sx < sprite.width; sx++) {
      const from = (sy * sprite.width + sx) * 4
      const alpha = sprite.data[from + 3] ?? 0
      let source = sprite.data
      let at = from
      if (alpha === 0) {
        if (background === undefined) {
          continue
        }
        source = background.data
        at = ((sy % background.height) * background.width + (sx % background.width)) * 4
      }
      const opaque = alpha !== 0
      for (let dx = 0; dx < factor; dx++) {
        const to = first + (sx * factor + dx) * 4
        data[to] = source[at] ?? 0
        data[to + 1] = source[at + 1] ?? 0
        data[to + 2] = source[at + 2] ?? 0
        data[to + 3] = opaque ? 255 : (source[at + 3] ?? 0)
      }
    }
    for (let dy = 1; dy < factor; dy++) {
      data.copyWithin(first + dy * rowBytes, first, first + rowBytes)
    }
  }
  return { width, height, data }
}

const briefLines = (brief: Brief) => [
  `Mood: ${brief.mood}`,
  `Palette: ${brief.palette.join(', ')}`,
  `Pixel scale: ${brief.pixelScale}`,
  `Outline: ${brief.outline.rule}${brief.outline.colour === undefined ? '' : ` ${brief.outline.colour}`}`,
  `Light: ${brief.light}`,
]

const RESPONSE = `Answer with one JSON object and nothing else: {"fit":n,"style":n,"set":n,"form":n,"mood":n}. Each n is a whole number from 0 to ${MAX_SCORE}.`

const prompt = (rubric: string, brief: Brief, words: string | null): string =>
  [
    'Score an image against the rubric. Read the file a.png in the current folder with the Read tool.',
    words === null ?
      'The image is a contact sheet of all sprites of one game.'
    : 'The image is one sprite, enlarged 8 times, on the background of the game.',
    '',
    rubric.trim(),
    '',
    ...briefLines(brief),
    ...(words === null ? [] : [`Slot words: ${words}`]),
    '',
    RESPONSE,
  ].join('\n')

const parseScores = (text: string): Record<CriterionName, number> | null => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) {
    return null
  }
  let value: unknown
  try {
    value = JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const scores = {} as Record<CriterionName, number>
  for (const name of CRITERIA) {
    const score = (value as Record<string, unknown>)[name]
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
      return null
    }
    scores[name] = score
  }
  return scores
}

const summarise = (samples: Record<CriterionName, number>[]): RubricScore => {
  if (samples.length < MIN_VALID) {
    return 'no-result'
  }
  const criteria = {} as Record<CriterionName, Criterion>
  let sum = 0
  for (const name of CRITERIA) {
    const values = samples.map((sample) => sample[name])
    const mean = values.reduce((a, b) => a + b, 0) / values.length
    const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length
    criteria[name] = { mean: round4(mean), sd: round4(Math.sqrt(variance)) }
    sum += mean
  }
  return { criteria, total: round4((sum / CRITERIA.length) * TOTAL_FACTOR), valid: samples.length }
}

/**
 * Part S total: the mean of the totals of the sprites and of the set that have a result, or `null` with none.
 */
export const totalS = (s: PartS): number | null => {
  const totals = [...Object.values(s.sprites), s.set].flatMap((score) => (score === 'no-result' ? [] : [score.total]))
  return totals.length === 0 ? null : round4(totals.reduce((a, b) => a + b, 0) / totals.length)
}

/**
 * Scores each sprite and the set against the rubric. A sample is one run of the runner, with one retry on an
 * answer that has no valid object. A run that fails is an invalid sample, and its message goes in `errors`.
 * `ClaudeMissingError` passes through.
 */
export const scoreAbsolute = async ({
  runner,
  pack,
  rubric,
  brief,
  slots,
  images,
  sheet,
  seed,
}: {
  runner: ModelRunner
  pack: JudgePack
  rubric: string
  brief: Brief
  slots: readonly Slot[]
  images: Map<string, Image>
  sheet: Image
  seed: number
}): Promise<PartS> => {
  const errors: string[] = []
  const sprites = slots.filter((slot) => slot.name !== brief.background)
  const background = images.get(brief.background)
  const next = random(seed)
  const valid = new Map<string, Record<CriterionName, number>[]>()

  const encoded = new Map<string, Uint8Array>()
  const sample = async (key: string, words: string | null, make: () => Image) => {
    let bytes = encoded.get(key)
    if (bytes === undefined) {
      bytes = writePng(make())
      encoded.set(key, bytes)
    }
    const request = { prompt: prompt(rubric, brief, words), images: [bytes], model: pack.model }
    for (let attempt = 0; attempt < 2; attempt++) {
      let text: string
      try {
        text = await runner(request)
      } catch (error) {
        if (error instanceof ClaudeMissingError) {
          throw error
        }
        errors.push(error instanceof Error ? error.message : String(error))
        return
      }
      const scores = parseScores(text)
      if (scores !== null) {
        valid.set(key, [...(valid.get(key) ?? []), scores])
        return
      }
    }
  }

  const present = sprites.filter((slot) => images.has(slot.name))
  for (let n = 0; n < pack.samples; n++) {
    for (const slot of shuffle(present, next)) {
      await sample(slot.name, brief.slots[slot.name] ?? slot.description, () =>
        spriteRequestImage(images.get(slot.name) as Image, background),
      )
    }
    await sample('\0set', null, () => sheet)
  }

  return {
    sprites: Object.fromEntries(sprites.map((slot) => [slot.name, summarise(valid.get(slot.name) ?? [])] as const)),
    set: summarise(valid.get('\0set') ?? []),
    seed,
    errors,
  }
}
