/**
 * The judge of the image pipeline: the samples, the mean, and the notes. The stage scripts and `loadJudge()` of
 * `./node` use this one file. The file uses no Node.js API and no random value.
 */
import { ModelCommandError, type ModelAnswer, type ModelRequest, type PictureNotes } from '@thrashplay/wishem-scripts'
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
  `You check the notes of an art director for a leak. Answer with {"leak": <true or false>, "reason": <text>, ` +
  `"notes": [<text>]} and no other text. answer form: leak. A note leaks when it quotes or restates the criteria, or ` +
  `names a part of the criteria that the note does not need to describe the picture. When no note leaks, answer ` +
  `leak false. When a note leaks, answer leak true and give in notes the same notes with only the leaking part of ` +
  `each note cut out or reworded. Keep each other word of the notes as it is. Do not add a new note.\n` +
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
 * The note `judge`: `j2/<model>/<checkModel>/<samples>/<criteria mark>`.
 */
export const judgeVersion = (s: JudgeSettings, criteriaMark: string): string =>
  `j2/${s.model ?? DEFAULT_MODEL}/${s.checkModel ?? DEFAULT_CHECK_MODEL}/${samplesOf(s)}/${criteriaMark}`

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
const sampleOne = async (asked: ModelRequest, call: ModelCall): Promise<Sampled> => {
  let tokens = 0
  let commandProblem: string | undefined
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let answer: ModelAnswer
    try {
      answer = await call(asked)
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

const FEATURE_WORDS = [
  'stage',
  'stages',
  'pipeline',
  'pipelines',
  'reference',
  'references',
  'refine',
  'wish',
  'wishes',
  'wishem',
  'workbench',
  'prompt',
  'generate',
  'asset',
  'assets',
]
const FEATURE_PATTERN = new RegExp(`\\b(${FEATURE_WORDS.join('|')})\\b`, 'gi')
const MAX_NOTE_LENGTH = 500
const MAX_REFUSED = 3
const BAD_CHECK_ANSWER = 'The check answer is not of the form.'
const REMOVED = '[removed]'

const parseCheck = (text: string): { leak: boolean; reason: string; notes?: string[] } | undefined => {
  let value: unknown
  try {
    value = parseAnswer(text)
  } catch {
    return undefined
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined
  }
  const { leak, reason, notes } = value as { leak?: unknown; reason?: unknown; notes?: unknown }
  if (typeof leak !== 'boolean' || typeof reason !== 'string') {
    return undefined
  }
  if (notes === undefined || !leak) {
    return leak ? undefined : { leak, reason }
  }
  return Array.isArray(notes) && notes.every((note): note is string => typeof note === 'string') ?
      { leak, reason, notes }
    : undefined
}

/**
 * The fixed rules as a rewrite: the first `limit` notes, each note cut to 500 characters, and each word of the feature
 * list replaced. An empty note is dropped.
 */
const tidy = (notes: readonly string[], limit: number): string[] =>
  notes
    .map((note) => note.slice(0, MAX_NOTE_LENGTH).replace(FEATURE_PATTERN, REMOVED))
    .filter((note) => note.trim() !== '')
    .slice(0, limit)

/**
 * The leak check of a bundle of notes: the fixed rules as a rewrite, then one ask of the check model. The check never
 * refuses a note for a leak. When it finds a leak, it gives the notes with only the leaking part of each note changed,
 * and `notes` is that rewrite. `leaked` is true when `notes` differs from the notes of the sample. A bundle with no notes
 * passes. A bad answer of the check, or a failure of the command, gives `ok` false: the check cannot rewrite then.
 */
export const checkBundle = async (
  notes: readonly string[],
  limit: number,
  o: { call: ModelCall; checkModel: string },
): Promise<{ ok: boolean; notes: string[]; leaked: boolean; reason: string; tokens: number }> => {
  const tidied = tidy(notes, limit)
  const fixed = tidied.length !== notes.length || tidied.some((note, index) => note !== notes[index])
  if (tidied.length === 0) {
    return { ok: true, notes: [], leaked: fixed, reason: '', tokens: 0 }
  }
  let answer: ModelAnswer
  try {
    answer = await o.call({
      model: o.checkModel,
      system: checkSystemText(CRITERIA_MARKER),
      text: `Notes: ${JSON.stringify(tidied)}`,
      images: [],
    })
  } catch (error) {
    if (error instanceof ModelCommandError) {
      return { ok: false, notes: [], leaked: false, reason: error.message, tokens: 0 }
    }
    throw error
  }
  const check = parseCheck(answer.text)
  if (check === undefined) {
    return { ok: false, notes: [], leaked: false, reason: BAD_CHECK_ANSWER, tokens: answer.tokens }
  }
  if (!check.leak || check.notes === undefined) {
    return { ok: true, notes: tidied, leaked: fixed, reason: check.reason, tokens: answer.tokens }
  }
  return { ok: true, notes: tidy(check.notes, limit), leaked: true, reason: check.reason, tokens: answer.tokens }
}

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
 * The result of one picture or set: the samples one after the other, the mean, and the notes after the leak check.
 */
const judgeOne = async (asked: ModelRequest, limit: number, o: JudgeOptions): Promise<JudgeResult> => {
  const judge = judgeVersion(o.settings, o.criteriaMark)
  const count = samplesOf(o.settings)
  const samples: Sample[] = []
  let tokens = 0
  let commandProblem: string | undefined
  for (let i = 0; i < count; i += 1) {
    const sampled = await sampleOne(asked, o.call)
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
  let candidate: Sample | undefined = nearestOf(samples, mean)
  let passed: string[] = []
  const rawRefused: string[][] = []
  const checkModel = o.settings.checkModel ?? DEFAULT_CHECK_MODEL
  while (candidate !== undefined) {
    const check = await checkBundle(candidate.notes, limit, { call: o.call, checkModel })
    tokens += check.tokens
    if (check.leaked) {
      rawRefused.push([...candidate.notes])
    }
    if (check.ok) {
      passed = check.notes
      break
    }
    rawRefused.push([...candidate.notes])
    candidate = undefined
    if (rawRefused.length < MAX_REFUSED) {
      const sampled = await sampleOne(asked, o.call)
      tokens += sampled.tokens
      candidate = sampled.sample
    }
  }
  return {
    score: oneDecimal(mean),
    spread: oneDecimal(Math.sqrt(variance)),
    notes: passed,
    held: candidate === undefined,
    refused: rawRefused.length,
    tokens,
    judge,
    rawRefused,
  }
}

/**
 * The result for each picture, in order. Each ask has one picture, and its text gives the slot name and the size of the
 * picture in pixels. A failure of `call` that is not a
 * `ModelCommandError` is not caught.
 */
export const judgePictures = async (pictures: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult[]> => {
  const results: JudgeResult[] = []
  for (const { name, picture } of pictures) {
    results.push(
      await judgeOne(
        {
          model: o.settings.model ?? DEFAULT_MODEL,
          system: judgeSystemText(CRITERIA_MARKER),
          text: `Slot: ${name}. Size: ${String(picture.width)} x ${String(picture.height)} pixels.\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_PICTURE} notes.`,
          images: [o.encode(scaleUp(picture))],
        },
        NOTES_LIMIT_PICTURE,
        o,
      ),
    )
  }
  return results
}

const fileName = (index: number): string => `${String.fromCharCode(97 + index)}.png`

/**
 * The result for a set of pictures. Each ask has each picture of the set, with its file name in the text.
 */
export const judgeSet = (set: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult> => {
  const names = set.map(({ name }, index) => `${fileName(index)}: ${name}`).join('\n')
  return judgeOne(
    {
      model: o.settings.model ?? DEFAULT_MODEL,
      system: setJudgeSystemText(CRITERIA_MARKER),
      text: `${names}\nAnswer form: ${ANSWER_FORM}. Give at most ${NOTES_LIMIT_SET} notes.`,
      images: set.map(({ picture }) => o.encode(scaleUp(picture))),
    },
    NOTES_LIMIT_SET,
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
