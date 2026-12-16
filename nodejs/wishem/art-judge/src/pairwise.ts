import { ClaudeMissingError } from './errors.js'
import type { Brief, Slot } from './inputs.js'
import type { Ladder } from './ladder.js'
import type { JudgePack } from './pack.js'
import { writePng } from './png.js'
import type { Image } from './png.js'
import { round4 } from './round.js'
import type { ModelRunner } from './runner.js'
import { renderSheet } from './sheet.js'

export interface Comparison {
  level: number
  round: number
  answers: ['a' | 'b' | 'invalid', 'a' | 'b' | 'invalid']
  score: 0 | 0.5 | 1
}

const LOW = 600
const HIGH = 2400
const PRECISION = 0.01
const SCALE = 400

/**
 * The rating R that solves `Σ (score - 1 / (1 + 10^((anchor - R) / 400))) = 0`. It uses bisection on
 * [600, 2400] to 0.01, and gives 1500 with no comparison.
 */
export const fitRating = (comparisons: readonly { anchor: number; score: number }[]): number => {
  const gap = (rating: number) =>
    comparisons.reduce((sum, { anchor, score }) => sum + score - 1 / (1 + 10 ** ((anchor - rating) / SCALE)), 0)
  let low = LOW
  let high = HIGH
  while (high - low > PRECISION) {
    const middle = (low + high) / 2
    const value = gap(middle)
    if (value === 0) {
      return middle
    }
    if (value > 0) {
      low = middle
    } else {
      high = middle
    }
  }
  return Math.round(((low + high) / 2) * 100) / 100
}

const prompt = (brief: Brief): string =>
  [
    'Compare two sets of sprites of one game. Read the files a.png and b.png in the current folder with the Read tool.',
    'Each image is a contact sheet of all sprites of one set.',
    'Decide which set fits the brief better: the palette, the pixel grid, the outline, the light, and the mood.',
    '',
    `Mood: ${brief.mood}`,
    `Palette: ${brief.palette.join(', ')}`,
    `Pixel scale: ${brief.pixelScale}`,
    `Outline: ${brief.outline.rule}${brief.outline.colour === undefined ? '' : ` ${brief.outline.colour}`}`,
    `Light: ${brief.light}`,
    '',
    'Answer with one JSON object and nothing else: {"better":"a"} or {"better":"b"}.',
  ].join('\n')

const parseAnswer = (text: string): 'a' | 'b' | 'invalid' => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) {
    return 'invalid'
  }
  try {
    const better = (JSON.parse(text.slice(start, end + 1)) as { better?: unknown } | null)?.better
    return better === 'a' || better === 'b' ? better : 'invalid'
  } catch {
    return 'invalid'
  }
}

/**
 * Compares the sheet of the set with the sheet of each anchor, for each round of `pairRounds`, with the two
 * positions. One answer for the set and one for the anchor is a win (1) or a loss (0). Else the pair is a
 * tie (0.5), also for an invalid answer or a failed run. With no valid answer at all, the rating is `null`. A
 * failed run puts its message in `errors`.
 * `ClaudeMissingError` passes through.
 */
export const rateAgainstLadder = async ({
  runner,
  pack,
  brief,
  sheet,
  ladder,
  slots,
}: {
  runner: ModelRunner
  pack: JudgePack
  brief: Brief
  sheet: Image
  ladder: Ladder
  slots: readonly Slot[]
}): Promise<{ rating: number | null; comparisons: Comparison[]; errors: string[] }> => {
  const errors: string[] = []
  const text = prompt(brief)
  const setBytes = writePng(sheet)
  const ask = async (images: Uint8Array[]) => {
    try {
      return parseAnswer(await runner({ prompt: text, images, model: pack.model }))
    } catch (error) {
      if (error instanceof ClaudeMissingError) {
        throw error
      }
      errors.push(error instanceof Error ? error.message : String(error))
      return 'invalid'
    }
  }
  const comparisons: Comparison[] = []
  for (const { level, images } of ladder.levels) {
    const anchorBytes = writePng(renderSheet({ images, slots, brief }))
    for (let round = 0; round < pack.pairRounds; round++) {
      const first = await ask([setBytes, anchorBytes])
      const second = await ask([anchorBytes, setBytes])
      const score =
        first === 'a' && second === 'b' ? 1
        : first === 'b' && second === 'a' ? 0
        : 0.5
      comparisons.push({ level, round, answers: [first, second], score })
    }
  }
  const rating = fitRating(
    comparisons.map((comparison) => ({
      anchor: ladder.levels[comparison.level]?.rating ?? 1500,
      score: comparison.score,
    })),
  )
  const answered = comparisons.some((comparison) => comparison.answers.some((answer) => answer !== 'invalid'))
  return { rating: answered ? round4(rating) : null, comparisons, errors }
}
