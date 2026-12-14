/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'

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
