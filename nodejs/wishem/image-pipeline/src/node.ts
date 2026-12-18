/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'
import type { ModelAnswer, ModelRequest, PictureNotes } from '@thrashplay/wishem-scripts'
import { registerVersionHook } from '@thrashplay/wishem-scripts/version-hook'
import { readStageFrom, type BuiltInStage } from './built-in-stage.js'
import { builtInDefinitions } from './definitions.js'
import { PIPELINE_TYPE } from './ids.js'

export type { BuiltInStage } from './built-in-stage.js'

/**
 * The folder of the scripts of the stage types of Wishem: the value of `builtInScripts`.
 */
export const stagesFolder = fileURLToPath(new URL('../stages', import.meta.url))

/**
 * The text of each code file of the stages folder, by its name, for `stageTypesOf`.
 */
export const readStageFiles = async (): Promise<Record<string, string>> => {
  const names = (await readdir(stagesFolder)).filter((file) => isCodeFileName('scripts', file)).sort()
  return Object.fromEntries(
    await Promise.all(names.map(async (file) => [file, await readFile(join(stagesFolder, file), 'utf8')] as const)),
  )
}

/**
 * The code and the sidecars of a stage type of Wishem, for a copy. No value for a label that is not one.
 */
export const readBuiltInStage = (label: string): Promise<BuiltInStage | undefined> =>
  readStageFrom(
    stagesFolder,
    // Pipeline is not a stage type, although its sidecar has the key `stage`.
    builtInDefinitions.filter(({ id }) => id !== PIPELINE_TYPE),
    label,
  )

/**
 * The estimate in US dollars of a run of `Generate`, or no value for a size with no row in the price table.
 */
export type GeneratePrice = (
  settings: { width?: number; height?: number; count?: number; references?: readonly unknown[] },
  refine: boolean,
) => number | undefined

/**
 * `generatePrice` of the stages folder. The file is not in `dist`: the hook of the script loads strips its types in a
 * `node_modules` folder. The hook gives the query only to the files of one folder, so this loads the table itself.
 */
export const loadGeneratePrice = async (): Promise<GeneratePrice> => {
  registerVersionHook()
  const url = `${new URL('../stages/views/generate-price.ts', import.meta.url).href}?load=0`
  const loaded = (await import(/* @vite-ignore */ url)) as { generatePrice: GeneratePrice }
  return loaded.generatePrice
}

/**
 * A picture of 8-bit RGBA pixels, row by row.
 */
export interface Rgba {
  readonly width: number
  readonly height: number
  readonly data: Uint8Array
}

/**
 * The result of one check: the verdict, the reason for a fail, and the measures.
 */
export interface Verdict {
  readonly pass: boolean
  readonly reason: string
  readonly measures: Readonly<Record<string, number>>
}

/**
 * A picture with the name that a verdict uses for it.
 */
export interface NamedPicture {
  readonly name: string
  readonly picture: Rgba
}

/**
 * A pair of neighbouring floor cells: `second` is to the right of or below `first`.
 */
export interface SeamPair {
  readonly first: string
  readonly second: string
  readonly side: 'right' | 'below'
}

/**
 * The settings of the gate `artifacts.lines`. See `LinesSettings` of `stages/image-checks.ts`.
 */
export interface LinesSettings {
  minRun?: number
  thick?: number
  step?: number
  sides?: number
  share?: number
}

/**
 * The settings of the gate `sizeSteady`. See `SizeSteadySettings` of `stages/image-checks.ts`.
 */
export interface SizeSteadySettings {
  ratio?: number
  height?: number
}

/**
 * The checks of `stages/image-checks.ts`.
 */
export interface Checks {
  size(p: Rgba, s: { width: number; height: number }): Verdict
  alpha(p: Rgba, s?: { opaque?: boolean }): Verdict
  palette(p: Rgba, s?: { colours?: number }): Verdict
  body(p: Rgba, s?: { share?: number }): Verdict
  setPalette(set: readonly NamedPicture[], s?: { colours?: number }): Verdict
  /**
   * The frames of one animation, in order.
   */
  frames(
    set: readonly NamedPicture[],
    s: { loop: boolean; differMin?: number; differMax?: number; differMaxLast?: number; silhouette?: number },
  ): Verdict
  /**
   * The frames of one animation that does not loop, in order. The area grows from frame 1 to frame 3. Each later frame is smaller than the frame before it.
   */
  growth(set: readonly NamedPicture[], s?: { grow?: number }): Verdict
  /**
   * The frames of one animation, in order: the opaque pixel count (`ratio`) and the height of the opaque box (`height`)
   * stay steady from frame to frame.
   */
  sizeSteady(set: readonly NamedPicture[], s?: SizeSteadySettings): Verdict
  series(
    set: readonly NamedPicture[],
    s?: { keep2Min?: number; keep2Max?: number; keep3Min?: number; keep3Max?: number },
  ): Verdict
  /**
   * The floor tiles, named by slot, and the pairs of the layout.
   */
  seams(set: readonly NamedPicture[], s: { tile: number; pairs: readonly SeamPair[]; ratio?: number }): Verdict
  /**
   * One picture against each ground picture.
   */
  contrast(p: Rgba, grounds: readonly NamedPicture[], s?: { lightness?: number }): Verdict
  /**
   * The thin lines of one picture.
   */
  lines(p: Rgba, s?: LinesSettings): Verdict
  /**
   * The frames of one animation, in order: a frame that differs from frame 1 only on thin lines fails.
   */
  linesFrames(set: readonly NamedPicture[], s?: LinesSettings): Verdict
  /**
   * The opaque RGB colours of a picture as `#rrggbb`, sorted.
   */
  coloursOf(p: Rgba): readonly string[]
}

/**
 * `checks` of the stages folder: the file with the checks of the final check.
 */
export const loadChecks = async (): Promise<Checks> => {
  registerVersionHook()
  const url = `${new URL('../stages/image-checks.ts', import.meta.url).href}?load=0`
  const loaded = (await import(/* @vite-ignore */ url)) as { checks: Checks }
  return loaded.checks
}

/**
 * `judge-core` of the stages folder: the file that the stage scripts of the judge import.
 */
export interface Judge {
  CRITERIA_MARKER: typeof CRITERIA_MARKER
  judgeSystemText(criteria: string): string
  setJudgeSystemText(criteria: string): string
  animationJudgeSystemText(criteria: string): string
  screenshotJudgeSystemText(criteria: string): string
  scaleUp(p: Rgba): Rgba
  samplesOf(settings: JudgeSettings): number
  concurrencyOf(settings: JudgeSettings): number
  createLimiter(limit: number): Limiter
  judgeVersion(settings: JudgeSettings, criteriaMark: string): string
  judgePictures(pictures: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult[]>
  judgeSet(set: readonly NamedPicture[], o: JudgeOptions): Promise<JudgeResult>
  judgeAnimation(animation: JudgedAnimation, o: JudgeOptions): Promise<JudgeResult>
  judgeScreenshot(screenshot: JudgedScreenshot, o: JudgeOptions): Promise<JudgeResult>
  contactSheet(set: readonly NamedPicture[]): Rgba
  notesOfResult(result: JudgeResult): PictureNotes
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

export interface JudgeOptions {
  call: ModelCall
  criteriaMark: string
  settings: JudgeSettings
  encode: (p: Rgba) => Uint8Array
  limiter?: Limiter
  cache?: JudgeCache
  sleep?: (ms: number) => Promise<void>
}

const loadJudgeFile = async (): Promise<Judge> => {
  registerVersionHook()
  const url = `${new URL('../stages/judge-core.ts', import.meta.url).href}?load=0`
  return (await import(/* @vite-ignore */ url)) as Judge
}

let judge: Promise<Judge> | undefined

/**
 * The judge of the stages folder, for a caller in a Node.js process: `judgePictures`, `judgeSet`, and
 * `notesOfResult`. The caller gives a model call, the criteria mark, the settings, and a PNG encoder.
 */
export const loadJudge = (): Promise<Judge> => (judge ??= loadJudgeFile())

/**
 * The place of the criteria in a fixed text. The host puts the criteria in place of it.
 */
export const CRITERIA_MARKER = '{{criteria}}' as const

/**
 * The fixed system text of the judge of a picture.
 */
export const judgeSystemText = async (criteria: string): Promise<string> =>
  (await loadJudge()).judgeSystemText(criteria)

/**
 * The fixed system text of the judge of a set.
 */
export const setJudgeSystemText = async (criteria: string): Promise<string> =>
  (await loadJudge()).setJudgeSystemText(criteria)

/**
 * The fixed system text of the judge of an animation.
 */
export const animationJudgeSystemText = async (criteria: string): Promise<string> =>
  (await loadJudge()).animationJudgeSystemText(criteria)

/**
 * The fixed system text of the judge of a screenshot.
 */
export const screenshotJudgeSystemText = async (criteria: string): Promise<string> =>
  (await loadJudge()).screenshotJudgeSystemText(criteria)

/**
 * The fixed system texts of the judge in the marker form: the judge of a picture, of a set, of an animation, and of a screenshot. The model host puts the criteria in place of the marker of each one.
 */
export const judgeFixedTexts = async (): Promise<readonly string[]> => {
  const loaded = await loadJudge()
  const marker = loaded.CRITERIA_MARKER
  return [
    loaded.judgeSystemText(marker),
    loaded.setJudgeSystemText(marker),
    loaded.animationJudgeSystemText(marker),
    loaded.screenshotJudgeSystemText(marker),
  ]
}

export { attachPipelineHistory, HISTORY_LIMIT } from './history.js'
export type { ListedState, PipelineHistory, PipelineHistoryFile, PipelineHistoryOptions } from './history.js'
