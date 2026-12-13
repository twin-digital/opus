/// <reference types="node" />
import { createHash } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import { isCodeFileName, type CodePart } from '@thrashplay/wishem-core'
import { readCodeFile } from './code-file.js'
import { errorText } from './error-text.js'
import { SIDECAR_SUFFIX } from './suffixes.js'
import { ScriptError } from './types.js'

const sha256 = (...parts: (string | Uint8Array)[]): string => {
  const hash = createHash('sha256')
  for (const part of parts) {
    hash.update(part)
  }
  return hash.digest('hex')
}

export interface ScriptDigests {
  readonly digests: Readonly<Record<string, string>>
  readonly digest: string
}

/**
 * The names of the scripts of a list of code file names: the sidecar names without the suffix.
 */
const scriptNames = (names: readonly string[]): string[] =>
  names.filter((file) => file.endsWith(SIDECAR_SUFFIX)).map((file) => file.slice(0, -SIDECAR_SUFFIX.length))

/**
 * Gives the code file names of `scripts`, in the order of the names.
 */
const codeNames = (names: readonly string[]): string[] => names.filter((file) => isCodeFileName('scripts', file)).sort()

const setDigest = (entries: readonly (readonly [string, string])[]): string =>
  sha256(...entries.map(([name, value]) => `${name}:${value}\n`))

/**
 * The digests of the files of one folder. A file name that is not a code file name has no effect.
 * A string is hashed as its UTF-8 bytes.
 */
export const digestScriptFiles = (files: Readonly<Record<string, string | Uint8Array>>): ScriptDigests => {
  const names = codeNames(Object.keys(files))
  const scripts = scriptNames(names)
  const own = new Set(scripts.flatMap((name) => [`${name}${SIDECAR_SUFFIX}`, `${name}.ts`]))
  const helpers = names.filter((file) => !own.has(file))
  const digests: Record<string, string> = {}
  for (const name of scripts) {
    const mine = [`${name}.ts`, `${name}${SIDECAR_SUFFIX}`].filter((file) => names.includes(file))
    const selected = [...mine, ...helpers].sort()
    digests[name] = sha256(...selected.flatMap((file) => [sha256(file, '\0', files[file]), '\n']))
  }
  return { digests, digest: setDigest(Object.entries(digests)) }
}

const componentTypeOf = (content: string | Uint8Array | undefined): string | undefined => {
  try {
    const text = typeof content === 'string' ? content : new TextDecoder().decode(content)
    const { componentType } = JSON.parse(text) as { componentType?: unknown }
    return typeof componentType === 'string' ? componentType : undefined
  } catch {
    return undefined
  }
}

/**
 * A built-in script: its name and its component type.
 */
export interface BuiltInScript {
  readonly name: string
  readonly componentType: string | undefined
}

/**
 * The problem of a script of the scripts folder that a built-in script keeps out, or `undefined`.
 */
export const clashProblem = (
  builtIns: readonly BuiltInScript[],
  name: string,
  componentType: string | undefined,
): string | undefined => {
  if (builtIns.some((builtIn) => builtIn.name === name)) {
    return `${name}: the name is the name of a script that comes with Wishem`
  }
  return componentType !== undefined && builtIns.some((builtIn) => builtIn.componentType === componentType) ?
      `${name}: the component type has a script that comes with Wishem`
    : undefined
}

/**
 * The digests of a load. `digests` holds the scripts that load. `digest` also holds each script that a built-in script
 * keeps out, so a change of the problems of a load changes it.
 */
export const digestLoadFiles = (
  files: Readonly<Record<string, string | Uint8Array>>,
  builtInFiles?: Readonly<Record<string, string | Uint8Array>>,
): ScriptDigests => {
  const own = digestScriptFiles(files)
  if (builtInFiles === undefined) {
    return own
  }
  const builtIn = digestScriptFiles(builtInFiles).digests
  const builtIns = Object.keys(builtIn).map((name) => ({
    name,
    componentType: componentTypeOf(builtInFiles[`${name}${SIDECAR_SUFFIX}`]),
  }))
  const entries = [...Object.entries(builtIn), ...Object.entries(own.digests)].sort(([left], [right]) =>
    left < right ? -1
    : left > right ? 1
    : 0,
  )
  const loads = ([name, value]: [string, string]): boolean =>
    value === builtIn[name] ||
    clashProblem(builtIns, name, componentTypeOf(files[`${name}${SIDECAR_SUFFIX}`])) === undefined
  return { digests: Object.fromEntries(entries.filter(loads)), digest: setDigest(entries) }
}

/**
 * The digests of the `scripts/` entries of a code part.
 */
export const codeDigests = (part: CodePart): ScriptDigests =>
  digestScriptFiles(
    Object.fromEntries(
      Object.entries(part)
        .filter(([path]) => path.startsWith('scripts/'))
        .map(([path, text]) => [path.slice('scripts/'.length), text]),
    ),
  )

/**
 * Reads the code files of the folder. Imports nothing.
 */
export const readScriptFiles = async (folder: string): Promise<Record<string, string | Uint8Array>> => {
  let all: string[]
  try {
    all = await readdir(folder)
  } catch (error) {
    throw new ScriptError(`${folder}: the folder of the scripts cannot be read: ${errorText(error)}`)
  }
  const names = codeNames(all)
  const required = new Set(scriptNames(names).flatMap((name) => [`${name}${SIDECAR_SUFFIX}`, `${name}.ts`]))
  const files: Record<string, string | Uint8Array> = {}
  for (const file of names) {
    const text = await readCodeFile(folder, file)
    if (text !== undefined) {
      files[file] = text
    } else if (required.has(file)) {
      throw new ScriptError(`${file}: the file cannot be read: the file does not exist`)
    }
    // An editor removes its temporary files: a helper file that is gone has no effect.
  }
  return files
}

/**
 * Reads and hashes the code files of the folder and of `builtInScripts`. Imports nothing.
 */
export const readScriptDigests = async (
  folder: string,
  options: { builtInScripts?: string | undefined } = {},
): Promise<ScriptDigests> => {
  const { builtInScripts } = options
  return digestLoadFiles(
    await readScriptFiles(folder),
    builtInScripts === undefined ? undefined : await readScriptFiles(builtInScripts),
  )
}
