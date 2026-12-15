/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'
import { registerVersionHook } from '@thrashplay/wishem-scripts/version-hook'
import { readStageFrom, type BuiltInStage } from './built-in-stage.js'
import { builtInDefinitions } from './definitions.js'
import { PIPELINE_TYPE } from './ids.js'
import type { Checks } from '../stages/image-checks.js'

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

export type { Checks, NamedPicture, Rgba, Verdict } from '../stages/image-checks.js'

/**
 * `checks` of the stages folder: the file that the stage scripts of the image checks import.
 */
export const loadChecks = async (): Promise<Checks> => {
  registerVersionHook()
  const url = `${new URL('../stages/image-checks.ts', import.meta.url).href}?load=0`
  const loaded = (await import(/* @vite-ignore */ url)) as { checks: Checks }
  return loaded.checks
}

export { attachPipelineHistory, HISTORY_LIMIT } from './history.js'
export type { ListedState, PipelineHistory, PipelineHistoryFile, PipelineHistoryOptions } from './history.js'
