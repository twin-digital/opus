/**
 * The judge of the image pipeline: the samples, the mean, and the notes. The stage scripts and `loadJudge()` of
 * `./node` use this one file. The file uses no Node.js API and no random value.
 */
import { ModelCommandError, type ModelAnswer, type ModelRequest } from '@thrashplay/wishem-scripts'
import type { NamedPicture, Rgba } from './image-checks.ts'

export type { NamedPicture, Rgba } from './image-checks.ts'

export type ModelCall = (request: ModelRequest) => Promise<ModelAnswer>

export interface JudgeSettings {
  samples?: number
  model?: string
  checkModel?: string
}

export interface Bundle {
  score?: number
  spread?: number
  notes: readonly string[]
  held: boolean
  refused: number
  tokens: number
  judge: string
  problem?: string
}

export interface JudgeResult extends Bundle {
  rawRefused: readonly (readonly string[])[]
}

interface JudgeOptions {
  call: ModelCall
  criteriaMark: string
  settings: JudgeSettings
  encode: (p: Rgba) => Uint8Array
}

/**
 * The place of the criteria in a fixed text. The host puts the criteria in its place.
 */
export const CRITERIA_MARKER = '{{criteria}}' as const

const DEFAULT_MODEL = 'claude-opus-5-5'
const DEFAULT_CHECK_MODEL = 'claude-haiku-5-5'
const DEFAULT_SAMPLES = 3
const MAX_SIDE = 512
const MAX_FACTOR = 16
const NOTES_LIMIT_PICTURE = 3
const NOTES_LIMIT_SET = 5

const ANSWER_FORM = '{"score": <0 to 100>, "notes": [<text>]}'

/**
 * The fixed system text of the judge of one picture.
 */
export const judgeSystemText = (criteria: string): string =>
  `You are an art director. Score how well the picture meets the criteria, from 0 to 100. ` +
  `Talk about the picture only. Do not quote the criteria. Answer with the JSON answer form and no other text.\n` +
  `Criteria: ${criteria}`

/**
 * The fixed system text of the judge of a set of pictures.
 */
export const setJudgeSystemText = (criteria: string): string =>
  `You are an art director. Score how well the set of pictures meets the criteria, from 0 to 100. ` +
  `Talk about the pictures only, and name a picture by its file name when a note is about one picture. ` +
  `Do not quote the criteria. Answer with the JSON answer form and no other text.\n` +
  `Criteria: ${criteria}`

/**
 * The fixed system text of the leak check of a bundle of notes.
 */
export const checkSystemText = (criteria: string): string =>
  `You check the notes of an art director for a leak. Answer with {"leak": <true or false>, "reason": <text>} ` +
  `and no other text. answer form: leak. A note leaks when it quotes or restates the criteria, or names a part of ` +
  `the criteria that the note does not need to describe the picture.\n` +
  `Criteria: ${criteria}`

/**
 * The picture with each pixel repeated by the largest whole factor from 1 to 16 at which its longest side is at most
 * 512 pixels. A picture with a longer side than 512 keeps the factor 1 and is the same object.
 */
export const scaleUp = (p: Rgba): Rgba => {
  const longest = Math.max(p.width, p.height)
  const factor = longest > MAX_SIDE ? 1 : Math.max(1, Math.min(MAX_FACTOR, Math.floor(MAX_SIDE / longest)))
  if (factor === 1) {
    return p
  }
  const width = p.width * factor
  const height = p.height * factor
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor(y / factor) * p.width
    for (let x = 0; x < width; x += 1) {
      const from = (row + Math.floor(x / factor)) * 4
      data.set(p.data.subarray(from, from + 4), (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

const samplesOf = (settings: JudgeSettings): number => {
  const { samples } = settings
  return samples !== undefined && Number.isInteger(samples) && samples >= 1 && samples <= 5 ? samples : DEFAULT_SAMPLES
}

/**
 * The note `judge`: `j1/<model>/<checkModel>/<samples>/<criteria mark>`.
 */
export const judgeVersion = (s: JudgeSettings, criteriaMark: string): string =>
  `j1/${s.model ?? DEFAULT_MODEL}/${s.checkModel ?? DEFAULT_CHECK_MODEL}/${samplesOf(s)}/${criteriaMark}`

interface Sample {
  score: number
  notes: string[]
}

const parseSample = (text: string): Sample | undefined => {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined
  }
  const { score, notes } = value as { score?: unknown; notes?: unknown }
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) {
    return undefined
  }
  if (!Array.isArray(notes) || !notes.every((note): note is string => typeof note === 'string')) {
    return undefined
  }
  return { score, notes }
}

const oneDecimal = (x: number): number => Math.round(x * 10) / 10

/**
 * The samples of one picture or set: the asks one after the other, each bad answer tried one more time.
 */
const sampleAll = async (
  request: (model: string) => ModelRequest,
  o: JudgeOptions,
): Promise<{ samples: Sample[]; tokens: number; commandProblem?: string }> => {
  const count = samplesOf(o.settings)
  const asked = request(o.settings.model ?? DEFAULT_MODEL)
  const samples: Sample[] = []
  let tokens = 0
  let commandProblem: string | undefined
  for (let i = 0; i < count; i += 1) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let answer: ModelAnswer
      try {
        answer = await o.call(asked)
      } catch (error) {
        if (error instanceof ModelCommandError) {
          commandProblem = error.message
          continue
        }
        throw error
      }
      tokens += answer.tokens
      const sample = parseSample(answer.text)
      if (sample !== undefined) {
        samples.push(sample)
        break
      }
    }
  }
  return { samples, tokens, commandProblem }
}

const bundleOf = (
  samples: readonly Sample[],
  tokens: number,
  o: JudgeOptions,
  commandProblem?: string,
): JudgeResult => {
  const judge = judgeVersion(o.settings, o.criteriaMark)
  const count = samplesOf(o.settings)
  if (samples.length < count) {
    return {
      notes: [],
      held: false,
      refused: 0,
      tokens,
      judge,
      problem: `${samples.length} of ${count} samples are valid.${commandProblem === undefined ? '' : ` ${commandProblem}`}`,
      rawRefused: [],
    }
  }
  const mean = samples.reduce((sum, sample) => sum + sample.score, 0) / samples.length
  const variance = samples.reduce((sum, sample) => sum + (sample.score - mean) ** 2, 0) / samples.length
  let nearest = samples[0]
  for (const sample of samples) {
    if (Math.abs(sample.score - mean) < Math.abs(nearest.score - mean)) {
      nearest = sample
    }
  }
  return {
    score: oneDecimal(mean),
    spread: oneDecimal(Math.sqrt(variance)),
    notes: nearest.notes,
    held: false,
    refused: 0,
    tokens,
    judge,
    rawRefused: [],
  }
}

/**
 * The result for each picture, in order. Each ask has one picture. A failure of `call` is not caught.
 */
export const judgePictures = async (pictures: readonly Rgba[], o: JudgeOptions): Promise<JudgeResult[]> => {
  const results: JudgeResult[] = []
  for (const picture of pictures) {
    const { samples, tokens, commandProblem } = await sampleAll(
      (model) => ({
        model,
        system: judgeSystemText(CRITERIA_MARKER),
        text: `Answer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_PICTURE} notes.`,
        images: [o.encode(scaleUp(picture))],
      }),
      o,
    )
    results.push(bundleOf(samples, tokens, o, commandProblem))
  }
  return results
}

const fileName = (index: number): string => `${String.fromCharCode(97 + index)}.png`

/**
 * The result for a set of pictures. Each ask has each picture of the set, with its file name in the text.
 */
export const judgeSet = async (set: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult> => {
  const names = set.map(({ name }, index) => `${fileName(index)}: ${name}`).join('\n')
  const { samples, tokens, commandProblem } = await sampleAll(
    (model) => ({
      model,
      system: setJudgeSystemText(CRITERIA_MARKER),
      text: `${names}\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_SET} notes.`,
      images: set.map(({ picture }) => o.encode(scaleUp(picture))),
    }),
    o,
  )
  return bundleOf(samples, tokens, o, commandProblem)
}
