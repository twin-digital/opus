/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'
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
