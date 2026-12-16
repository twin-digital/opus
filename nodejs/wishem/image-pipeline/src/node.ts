/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'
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
 * The checks of `stages/image-checks.ts`.
 */
export interface Checks {
  size(p: Rgba, s: { width: number; height: number }): Verdict
  alpha(p: Rgba, s?: { opaque?: boolean }): Verdict
  palette(p: Rgba, s?: { colours?: number }): Verdict
  margin(p: Rgba, s?: { margin?: number; min?: number; max?: number }): Verdict
  body(p: Rgba, s?: { share?: number }): Verdict
  setPalette(set: readonly NamedPicture[], s?: { colours?: number }): Verdict
  pair(set: readonly NamedPicture[], s?: { differ?: number }): Verdict
  series(
    set: readonly NamedPicture[],
    s?: { keep2Min?: number; keep2Max?: number; keep3Min?: number; keep3Max?: number },
  ): Verdict
  /**
   * The opaque RGB colours of a picture as `#rrggbb`, sorted.
   */
  coloursOf(p: Rgba): readonly string[]
}

/**
 * `checks` of the stages folder: the file that the stage scripts of the image checks import.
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
export type Judge = typeof import('../stages/judge-core.ts')

const loadJudgeFile = async (): Promise<Judge> => {
  registerVersionHook()
  const url = `${new URL('../stages/judge-core.ts', import.meta.url).href}?load=0`
  return (await import(/* @vite-ignore */ url)) as Judge
}

let judge: Promise<Judge> | undefined

/**
 * The judge of the stages folder, for a caller in a Node.js process: `judgePictures`, `judgeSet`, `checkBundle`, and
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
 * The fixed system text of the leak check.
 */
export const checkSystemText = async (criteria: string): Promise<string> =>
  (await loadJudge()).checkSystemText(criteria)

/**
 * The three fixed system texts of the judge in the marker form: the judge of a picture, the judge of a set, and the
 * leak check. The model host puts the criteria in place of the marker of each one.
 */
export const judgeFixedTexts = async (): Promise<readonly string[]> => {
  const loaded = await loadJudge()
  const marker = loaded.CRITERIA_MARKER
  return [loaded.judgeSystemText(marker), loaded.setJudgeSystemText(marker), loaded.checkSystemText(marker)]
}

export { attachPipelineHistory, HISTORY_LIMIT } from './history.js'
export type { ListedState, PipelineHistory, PipelineHistoryFile, PipelineHistoryOptions } from './history.js'
