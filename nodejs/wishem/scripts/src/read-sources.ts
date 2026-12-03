/// <reference types="node" />
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'
import { readCodeFile } from './code-file.js'
import { errorText } from './error-text.js'
import { inScript } from './script-errors.js'
import { SIDECAR_SUFFIX } from './suffixes.js'
import { ScriptError, type ScriptScope, type ScriptSource } from './types.js'
import { registerVersionHook } from './version-hook.js'

const readSidecar = async (folder: string, file: string): Promise<unknown> => {
  const text = await readCodeFile(folder, file)
  if (text === undefined) {
    throw new ScriptError(`${file}: the file cannot be read: the file does not exist`)
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new ScriptError(`${file}: the text is not valid JSON`)
  }
}

let loadCounter = 0

/** Takes the next number of the load counter of the process. */
export const nextLoadToken = (): number => ++loadCounter

export interface ReadScriptSourcesOptions {
  /** The query `load` of the import URLs. Default: the next number of the load counter of the process. */
  token?: number
}

/**
 * Reads the sidecars and imports the code files of the folder, in the order of the names.
 * Each code file and each helper file of the folder gets the query `load=<token>`, so a call gives the files as they
 * are at the time of the call.
 */
export const readScriptSources = async (
  folder: string,
  options: ReadScriptSourcesOptions = {},
): Promise<ScriptSource[]> => {
  const token = options.token ?? nextLoadToken()
  registerVersionHook()
  let names: string[]
  try {
    names = await readdir(folder)
  } catch (error) {
    throw new ScriptError(`${folder}: the folder of the scripts cannot be read: ${errorText(error)}`)
  }
  // Each file that the loader can import follows the rule of the code part.
  for (const file of names.filter((name) => isCodeFileName('scripts', name)).sort()) {
    await readCodeFile(folder, file)
  }
  const sidecars = names.filter((name) => name.endsWith(SIDECAR_SUFFIX) && isCodeFileName('scripts', name)).sort()
  const sources: ScriptSource[] = []
  for (const file of sidecars) {
    const name = file.slice(0, -SIDECAR_SUFFIX.length)
    const codeFile = `${name}.ts`
    if (!names.includes(codeFile)) {
      throw new ScriptError(`${file}: the script has no code file ${codeFile}`)
    }
    const sidecar = await readSidecar(folder, file)
    const scope: ScriptScope = { name }
    let code: unknown
    try {
      const url = `${pathToFileURL(join(folder, codeFile)).href}?load=${token}`
      code = await inScript(scope, () => import(/* @vite-ignore */ url) as Promise<unknown>)
    } catch (error) {
      const text = inScript(scope, () => errorText(error))
      throw new ScriptError(`${codeFile}: the code file cannot be loaded: ${text}`)
    }
    sources.push({ name, scope, sidecar, code })
  }
  return sources
}
