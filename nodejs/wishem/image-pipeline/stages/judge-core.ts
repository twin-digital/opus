/**
 * The judge of the image pipeline: the samples, the mean, and the notes. The stage scripts and `loadJudge()` of
 * `./node` use this one file. The file uses no Node.js API and no random value.
 */
import {
  ModelCommandError,
  pictureFileName,
  type ModelAnswer,
  type ModelRequest,
  type PictureNotes,
} from '@thrashplay/wishem-scripts'
import type { NamedPicture, Rgba } from './image-checks.ts'

export type { NamedPicture, Rgba } from './image-checks.ts'

export type ModelCall = (request: ModelRequest) => Promise<ModelAnswer>

export interface JudgeSettings {
  samples?: number
  model?: string
  checkModel?: string
  /**
   * The most model asks open at one time: a whole number from 1 to 8, else 1.
   */
  concurrency?: number
}

/**
 * The judge results of earlier asks. The host gives the key of an ask and keeps the results.
 */
export interface JudgeCache {
  /**
   * The key of an ask: the pictures, the texts, the model, and the judge version.
   */
  keyOf: (request: ModelRequest, judge: string) => string
  get: (key: string) => Promise<JudgeResult | undefined>
  put: (key: string, result: JudgeResult) => Promise<void>
}

/**
 * A limit on the asks that are open at one time. A rate limit error lowers it.
 */
export interface Limiter {
  readonly limit: number
  run: <T>(task: () => Promise<T>) => Promise<T>
  /**
   * Halves the limit, to at least 1. It does nothing when the limit is no longer `from`.
   */
  lower: (from: number) => void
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
  /**
   * True when the result is from the cache: the judge made no model ask for it.
   */
  cached?: true
}

export interface JudgeResult extends Bundle {
  rawRefused: readonly (readonly string[])[]
}

interface JudgeOptions {
  call: ModelCall
  criteriaMark: string
  settings: JudgeSettings
  encode: (p: Rgba) => Uint8Array
  /**
   * The limit on open asks. Default: a new limit of the setting `concurrency`.
   */
  limiter?: Limiter
  /**
   * Results of `judgePictures` that are kept.
   */
  cache?: JudgeCache
  /**
   * The wait of a retry after a rate limit error. Default: a timer.
   */
  sleep?: (ms: number) => Promise<void>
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
const NOTES_LIMIT_ANIMATION = 3
const NOTES_LIMIT_SCREENSHOT = 5

const MAX_CONCURRENCY = 8
const RATE_LIMIT = /\b429\b|rate.?limit|too many requests/i
const BACKOFF_MS = [2000, 5000, 10_000, 20_000]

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
 * The fixed system text of the judge of an animation.
 */
export const animationJudgeSystemText = (criteria: string): string =>
  `You are an art director. The pictures are the frames of one animation, in the order of play. ` +
  `Score how well the animation meets the criteria as one creature or one effect in motion, from 0 to 100. ` +
  `Talk about the frames only, and name a frame by its file name when a note is about one frame. ` +
  `Do not quote the criteria. Answer with the JSON answer form and no other text.\n` +
  `Criteria: ${criteria}`

/**
 * The fixed system text of the judge of a screenshot of the game.
 */
export const screenshotJudgeSystemText = (criteria: string): string =>
  `You are an art director. The picture is a screenshot of the game, with each piece of art at its place in play. ` +
  `Score how well the art in the game meets the criteria, from 0 to 100. ` +
  `Talk about the picture only, and name a slot when a note is about one piece. ` +
  `Do not quote the criteria. Answer with the JSON answer form and no other text.\n` +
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

/**
 * The number of samples of the settings: a whole number from 1 to 5, else 3.
 */
export const samplesOf = (settings: JudgeSettings): number => {
  const { samples } = settings
  return samples !== undefined && Number.isInteger(samples) && samples >= 1 && samples <= 5 ? samples : DEFAULT_SAMPLES
}

/**
 * The concurrency of the settings: a whole number from 1 to 8, else 1.
 */
export const concurrencyOf = (settings: JudgeSettings): number => {
  const { concurrency } = settings
  return (
      concurrency !== undefined && Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= MAX_CONCURRENCY
    ) ?
      concurrency
    : 1
}

/**
 * A limiter for at most `limit` open tasks. The tasks start in the order of the calls.
 */
export const createLimiter = (limit: number): Limiter => {
  let max = limit
  let open = 0
  const waiting: (() => void)[] = []
  const next = () => {
    while (open < max && waiting.length > 0) {
      open += 1
      waiting.shift()?.()
    }
  }
  return {
    get limit() {
      return max
    },
    lower: (from) => {
      if (max === from) {
        max = Math.max(1, Math.floor(max / 2))
      }
    },
    run: async (task) => {
      await new Promise<void>((resolve) => {
        waiting.push(resolve)
        next()
      })
      try {
        return await task()
      } finally {
        open -= 1
        next()
      }
    },
  }
}

const timer = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The note `judge`: `j3/<model>/<checkModel>/<samples>/<criteria mark>`.
 */
export const judgeVersion = (s: JudgeSettings, criteriaMark: string): string =>
  `j3/${s.model ?? DEFAULT_MODEL}/${s.checkModel ?? DEFAULT_CHECK_MODEL}/${samplesOf(s)}/${criteriaMark}`

interface Sample {
  score: number
  notes: string[]
}

const FENCED = /^```[A-Za-z0-9_-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```$/

/**
 * Parses the answer of a model: one JSON value, or one JSON value alone in one fenced block. Other text is refused.
 */
const parseAnswer = (answer: string): unknown => {
  const text = answer.trim()
  const fenced = FENCED.exec(text)
  return JSON.parse(fenced === null ? text : fenced[1])
}

const parseSample = (text: string): Sample | undefined => {
  let value: unknown
  try {
    value = parseAnswer(text)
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

interface Sampled {
  sample?: Sample
  tokens: number
  commandProblem?: string
}

/**
 * One sample: the ask, with each bad answer tried one more time.
 */
const sampleOne = async (asked: ModelRequest, o: JudgeOptions, limiter: Limiter): Promise<Sampled> => {
  let tokens = 0
  let commandProblem: string | undefined
  const sleep = o.sleep ?? timer
  const callWithBackoff = async (): Promise<ModelAnswer> => {
    for (let retry = 0; ; retry += 1) {
      const at = limiter.limit
      try {
        return await o.call(asked)
      } catch (error) {
        if (!(error instanceof ModelCommandError) || !RATE_LIMIT.test(error.message) || retry >= BACKOFF_MS.length) {
          throw error
        }
        limiter.lower(at)
        await sleep(BACKOFF_MS[retry])
      }
    }
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let answer: ModelAnswer
    try {
      answer = await callWithBackoff()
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
      return { sample, tokens, commandProblem }
    }
  }
  return { tokens, commandProblem }
}

const MAX_NOTE_LENGTH = 500

/**
 * The notes of a sample: each note cut to 500 characters. An empty note has no text and is left out. The judge holds no
 * note back and changes no word of a note.
 */
const notesOf = (notes: readonly string[]): string[] =>
  notes.map((note) => note.slice(0, MAX_NOTE_LENGTH)).filter((note) => note.trim() !== '')

const nearestOf = (samples: readonly Sample[], mean: number): Sample => {
  let nearest = samples[0]
  for (const sample of samples) {
    if (Math.abs(sample.score - mean) < Math.abs(nearest.score - mean)) {
      nearest = sample
    }
  }
  return nearest
}

/**
 * The result of one picture or set: the samples, the mean, and the notes of the nearest sample. The samples run at the
 * same time, within the limit of open asks. The order of the samples does not change the result.
 */
const judgeOne = async (asked: ModelRequest, o: JudgeOptions): Promise<JudgeResult> => {
  const judge = judgeVersion(o.settings, o.criteriaMark)
  const count = samplesOf(o.settings)
  const limiter = o.limiter ?? createLimiter(concurrencyOf(o.settings))
  const samples: Sample[] = []
  let tokens = 0
  let commandProblem: string | undefined
  const sampledAll = await Promise.all(
    Array.from({ length: count }, () => limiter.run(() => sampleOne(asked, o, limiter))),
  )
  for (const sampled of sampledAll) {
    tokens += sampled.tokens
    commandProblem = sampled.commandProblem ?? commandProblem
    if (sampled.sample !== undefined) {
      samples.push(sampled.sample)
    }
  }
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
  return {
    score: oneDecimal(mean),
    spread: oneDecimal(Math.sqrt(variance)),
    notes: notesOf(nearestOf(samples, mean).notes),
    held: false,
    refused: 0,
    tokens,
    judge,
    rawRefused: [],
  }
}

/**
 * The result for each picture, in order. Each ask has one picture, and its text gives the slot name and the size of the
 * picture in pixels. A failure of `call` that is not a
 * `ModelCommandError` is not caught.
 */
export const judgePictures = async (pictures: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult[]> => {
  const judge = judgeVersion(o.settings, o.criteriaMark)
  const limited: JudgeOptions = { ...o, limiter: o.limiter ?? createLimiter(concurrencyOf(o.settings)) }
  const asks = pictures.map(({ name, picture }): ModelRequest => ({
    model: o.settings.model ?? DEFAULT_MODEL,
    system: judgeSystemText(CRITERIA_MARKER),
    text: `Slot: ${name}. Size: ${String(picture.width)} x ${String(picture.height)} pixels.\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_PICTURE} notes.`,
    images: [o.encode(scaleUp(picture))],
  }))
  const keys = o.cache === undefined ? undefined : asks.map((asked) => o.cache?.keyOf(asked, judge) ?? '')
  const kept =
    o.cache === undefined || keys === undefined ?
      []
    : await Promise.all(asks.map((_, at) => o.cache?.get(keys[at]) ?? Promise.resolve(undefined)))
  return Promise.all(
    asks.map(async (asked, at): Promise<JudgeResult> => {
      const hit = kept[at]
      if (hit !== undefined) {
        return { ...hit, tokens: 0, cached: true }
      }
      const result = await judgeOne(asked, limited)
      if (o.cache !== undefined && keys !== undefined && result.problem === undefined) {
        await o.cache.put(keys[at], result)
      }
      return result
    }),
  )
}

/**
 * The result for a set of pictures. Each ask has each picture of the set, with its file name in the text.
 */
export const judgeSet = (set: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult> => {
  const names = set.map(({ name }, index) => `${pictureFileName(index)}: ${name}`).join('\n')
  return judgeOne(
    {
      model: o.settings.model ?? DEFAULT_MODEL,
      system: setJudgeSystemText(CRITERIA_MARKER),
      text: `${names}\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_SET} notes.`,
      images: set.map(({ picture }) => o.encode(scaleUp(picture))),
    },
    o,
  )
}

export interface JudgedAnimation {
  name: string
  /**
   * The frames, in the order of play.
   */
  frames: readonly NamedPicture[]
  loop: boolean
  /**
   * The time of one frame, or `null` for one step of the game.
   */
  frameMs: number | null
}

export interface JudgedScreenshot {
  picture: Rgba
  /**
   * The slots in the screenshot, each one time.
   */
  slots: readonly string[]
}

/**
 * The result for one animation. One ask has each frame, in the order of play, with its file name and slot in the text.
 */
export const judgeAnimation = (animation: JudgedAnimation, o: JudgeOptions): Promise<JudgeResult> => {
  const play = animation.loop ? 'It plays in a loop.' : 'It plays one time.'
  const time = animation.frameMs === null ? 'one step of the game' : `${String(animation.frameMs)} ms`
  const names = animation.frames.map(({ name }, index) => `${pictureFileName(index)}: ${name}`).join('\n')
  return judgeOne(
    {
      model: o.settings.model ?? DEFAULT_MODEL,
      system: animationJudgeSystemText(CRITERIA_MARKER),
      text: `Animation: ${animation.name}. ${play} Each frame shows for ${time}.\n${names}\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_ANIMATION} notes.`,
      images: animation.frames.map(({ picture }) => o.encode(scaleUp(picture))),
    },
    o,
  )
}

/**
 * The result for one screenshot. One ask has one picture, and its text gives the size and the slots.
 */
export const judgeScreenshot = (screenshot: JudgedScreenshot, o: JudgeOptions): Promise<JudgeResult> => {
  const { picture, slots } = screenshot
  return judgeOne(
    {
      model: o.settings.model ?? DEFAULT_MODEL,
      system: screenshotJudgeSystemText(CRITERIA_MARKER),
      text: `Screenshot: ${String(picture.width)} x ${String(picture.height)} pixels. Slots in it: ${slots.join(', ')}.\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_SCREENSHOT} notes.`,
      images: [o.encode(scaleUp(picture))],
    },
    o,
  )
}

const HELD_NOTES = 'The notes were held back.'
const SHEET_COLUMNS = 5
const SHEET_GAP = 2

/**
 * The contact sheet of a set: each picture at the top left of a cell of the size of the largest picture, 5 cells in a
 * row, a gap of 2 transparent pixels between the cells.
 */
export const contactSheet = (set: readonly NamedPicture[]): Rgba => {
  const cellWidth = Math.max(...set.map(({ picture }) => picture.width))
  const cellHeight = Math.max(...set.map(({ picture }) => picture.height))
  const columns = Math.min(SHEET_COLUMNS, set.length)
  const rows = Math.ceil(set.length / SHEET_COLUMNS)
  const width = columns * cellWidth + (columns - 1) * SHEET_GAP
  const height = rows * cellHeight + (rows - 1) * SHEET_GAP
  const data = new Uint8Array(width * height * 4)
  for (const [at, { picture }] of set.entries()) {
    const left = (at % SHEET_COLUMNS) * (cellWidth + SHEET_GAP)
    const top = Math.floor(at / SHEET_COLUMNS) * (cellHeight + SHEET_GAP)
    for (let y = 0; y < picture.height; y += 1) {
      data.set(
        picture.data.subarray(y * picture.width * 4, (y + 1) * picture.width * 4),
        ((top + y) * width + left) * 4,
      )
    }
  }
  return { width, height, data }
}

/**
 * The notes of a picture or of a sheet from a judge result.
 */
export const notesOfResult = (result: JudgeResult): PictureNotes => ({
  ...(result.score === undefined ? {} : { score: result.score }),
  ...(result.spread === undefined ? {} : { spread: result.spread }),
  ...(result.held ? { notes: HELD_NOTES }
  : result.notes.length === 0 ? {}
  : { notes: result.notes.join(' | ') }),
  tokens: result.tokens,
  refused: result.refused,
  judge: result.judge,
  ...(result.problem === undefined ? {} : { problem: result.problem }),
})
