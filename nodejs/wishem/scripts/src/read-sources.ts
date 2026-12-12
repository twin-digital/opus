/// <reference types="node" />
import { realpathSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isCodeFileName } from '@thrashplay/wishem-core'
import { readCodeFile } from './code-file.js'
import { deniedFolder, deniedPackage } from './denied-package.js'
import { errorText } from './error-text.js'
import { linkedPackageFolders, packageFolderOf, sidePackageFolders, type ScriptSide } from './packages.js'
import { inScript } from './script-errors.js'
import { SIDECAR_SUFFIX } from './suffixes.js'
import { ScriptError, type ScriptScope, type ScriptSource } from './types.js'
import { registerScriptsImportHook } from './scripts-import-hook.js'
import { onLoadRead, registerVersionHook } from './version-hook.js'

const readSidecar = async (folder: string, file: string, onRead: OnRead): Promise<unknown> => {
  const text = await readCodeFile(folder, file)
  if (text === undefined) {
    throw new ScriptError(`${file}: the file cannot be read: the file does not exist`)
  }
  onRead(file, text)
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new ScriptError(`${file}: the text is not valid JSON`)
  }
}

const MODULES_PATH = /[^\s()'"]*\/node_modules\/[^\s()'"]*/g

/**
 * The paths with a `node_modules` segment in a text, in order. A `file://` URL gives a path.
 */
const modulePaths = (text: string): string[] =>
  [...text.matchAll(MODULES_PATH)].flatMap(([match]) => {
    try {
      return [match.startsWith('file://') ? fileURLToPath(match.replace(/(?::\d+){0,2}$/, '')) : match]
    } catch {
      return []
    }
  })

const realPathOrUndefined = (path: string): string | undefined => {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

/**
 * The project root and the side of a folder `<root>/<side>/scripts`, or `undefined`.
 */
const projectSide = (folder: string): { root: string; side: ScriptSide } | undefined => {
  const sideFolder = dirname(resolve(folder))
  const side = basename(sideFolder)
  if (basename(resolve(folder)) !== 'scripts' || (side !== 'product' && side !== 'workbench')) {
    return undefined
  }
  return { root: dirname(sideFolder), side }
}

/**
 * The product process that loads the scripts: the text of a new package names the next step of the process.
 */
export type ProductProcess = 'play' | 'play-test' | 'check'

const PRODUCT_TEXT: Record<ProductProcess, (name: string) => string> = {
  play: (name) =>
    `The package ${name} was installed after the start of play. ` +
    `Play starts again to load ${name} when no task runs and no fault is held.`,
  'play-test': (name) =>
    `The package ${name} was installed after the start of the play-test. Start the play-test again to load ${name}.`,
  check: (name) =>
    `The package ${name} was installed after the start of the check. Check the scripts again to load ${name}.`,
}

const NEW_PACKAGE_TEXT: Record<ScriptSide, (name: string, productProcess: ProductProcess) => string> = {
  product: (name, productProcess) => PRODUCT_TEXT[productProcess](name),
  workbench: (name) =>
    `The package ${name} was installed after the start of the workbench scripts. ` +
    `Restart the workbench to load ${name}.`,
}

/**
 * The text for a refused read of a package folder of the side of the scripts folder, or `undefined`.
 */
const newPackageText = (folder: string, error: unknown, productProcess: ProductProcess): string | undefined => {
  const project = projectSide(folder)
  const name = deniedPackage(error)
  const packageFolder = deniedFolder(error)
  if (project === undefined || name === undefined || packageFolder === undefined) {
    return undefined
  }
  if (!linkedPackageFolders(project.root, project.side).has(packageFolder)) {
    return undefined
  }
  return NEW_PACKAGE_TEXT[project.side](name, productProcess)
}

/**
 * The real folder of the first package in the stack frames of the error (else in its message) that the side of the
 * scripts folder links. Gives `undefined` for a path of another place, and for a value that throws when it is read.
 */
const failedPackage = (folder: string, error: unknown): string | undefined => {
  try {
    const project = projectSide(folder)
    if (project === undefined) {
      return undefined
    }
    const allowed = sidePackageFolders(project.root, project.side)
    if (allowed.size === 0) {
      return undefined
    }
    const { stack, message } = error as { stack?: unknown; message?: unknown }
    const frames = typeof stack === 'string' ? stack.split('\n').filter((line) => /^\s+at /.test(line)) : []
    const texts = [...frames, ...(typeof message === 'string' ? [message] : [])]
    for (const path of texts.flatMap(modulePaths)) {
      const packageFolder = packageFolderOf(path)
      const real = packageFolder === undefined ? undefined : realPathOrUndefined(packageFolder)
      if (real !== undefined && allowed.has(real)) {
        return real
      }
    }
  } catch {
    // A hostile value or a missing path gives no folder.
  }
  return undefined
}

const PLACE = /(?:^|\s|\()((?:file:\/\/)?\/[^\s()?]+?)(?:\?[^\s():]*)?:(\d+)(?::\d+)?(?=\)?$)/

/**
 * The first place in the stack of the error that is a file of the folder, with a line: not in `node_modules`, and not
 * the code file. Gives `<file>:<line>` with the path in the folder with `/`, or `undefined`.
 */
const faultPlace = (folder: string, codeFile: string, error: unknown): string | undefined => {
  try {
    const { stack } = error as { stack?: unknown }
    if (typeof stack !== 'string') {
      return undefined
    }
    const root = resolve(folder)
    const codePath = join(root, codeFile)
    for (const line of stack.split('\n')) {
      const match = PLACE.exec(line)
      if (match === null) {
        continue
      }
      const path = match[1].startsWith('file://') ? fileURLToPath(match[1]) : match[1]
      const file = relative(root, path)
      if (path === codePath || file === '' || file.startsWith('..') || file.includes('node_modules')) {
        continue
      }
      return `${file.split(sep).join('/')}:${match[2]}`
    }
  } catch {
    // A hostile value gives no place.
  }
  return undefined
}

let loadCounter = 0

/**
 * Takes the next number of the load counter of the process.
 */
export const nextLoadToken = (): number => ++loadCounter

export interface ReadScriptSourcesOptions {
  /**
   * The query `load` of the import URLs. Default: the next number of the load counter of the process.
   */
  token?: number
  /**
   * Gets the content of each file of the folder that the call reads as a sidecar or loads as a module.
   */
  onRead?: (file: string, content: string | Uint8Array) => void
  /**
   * The product process that loads, for the text of a new package. Default: `'play'`.
   */
  productProcess?: ProductProcess
}

type OnRead = NonNullable<ReadScriptSourcesOptions['onRead']>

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
  registerScriptsImportHook()
  const onRead = options.onRead ?? (() => undefined)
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
    const sidecar = await readSidecar(folder, file, onRead)
    const scope: ScriptScope = { name }
    let code: unknown
    const stop = onLoadRead(token, onRead)
    try {
      const url = `${pathToFileURL(join(folder, codeFile)).href}?load=${token}`
      code = await inScript(scope, () => import(/* @vite-ignore */ url) as Promise<unknown>)
    } catch (error) {
      const text = inScript(
        scope,
        () => newPackageText(folder, error, options.productProcess ?? 'play') ?? errorText(error),
      )
      const packageFolder = inScript(scope, () => failedPackage(folder, error))
      const place = inScript(scope, () => faultPlace(folder, codeFile, error))
      const where = place === undefined ? '' : `${place}: `
      throw new ScriptError(`${codeFile}: the code file cannot be loaded: ${where}${text}`, { packageFolder })
    } finally {
      stop()
    }
    sources.push({ name, scope, sidecar, code })
  }
  return sources
}
