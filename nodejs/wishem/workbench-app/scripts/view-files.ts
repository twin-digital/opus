import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { isCodeFileName } from '@thrashplay/wishem-core'
import { readCodeFile } from '@thrashplay/wishem-scripts/code-file'

const SIDECAR_SUFFIX = '.view.json'
const VIEW_SUFFIX = '.tsx'
const FS_PREFIX = '/@fs'

export interface ProductViewPair {
  sidecar: string
  view: string
  /**
   * The view file or the sidecar cannot be transformed. The list request sets it when the workbench reports problems.
   */
  failed?: true
}

/**
 * Gives the reason when the code part does not hold the file as state, and `undefined` when it does or when the file
 * does not exist. A name that is not a view code file name is never a problem.
 */
export const viewFileProblem = async (folder: string, name: string): Promise<string | undefined> => {
  if (!isCodeFileName('views', name)) {
    return undefined
  }
  try {
    await readCodeFile(folder, name)
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * The line for a refused view file.
 */
export const refusedLine = (folder: string, name: string, reason: string) =>
  `wishem: ${resolve(folder, name)} is refused, so the view does not run: ${reason}`

/**
 * Logs one line for each file of the folder that is refused.
 */
export const logRefusedViewFiles = async (folder: string, log: (line: string) => void) => {
  for (const name of readdirSync(folder).sort()) {
    const reason = await viewFileProblem(folder, name)
    if (reason !== undefined) {
      log(refusedLine(folder, name, reason))
    }
  }
}

/**
 * The pairs of a sidecar and a view file in the folder. A refused file is not in a pair.
 */
export const productViewPairs = async (folder: string): Promise<ProductViewPair[]> => {
  const names = readdirSync(folder)
  const usable = new Set<string>()
  for (const name of names) {
    if ((await viewFileProblem(folder, name)) === undefined) {
      usable.add(name)
    }
  }
  return names
    .filter((name) => name.endsWith(SIDECAR_SUFFIX))
    .map((name) => name.slice(0, -SIDECAR_SUFFIX.length))
    .filter((base) => usable.has(`${base}${SIDECAR_SUFFIX}`) && usable.has(`${base}${VIEW_SUFFIX}`))
    .sort()
    .map((base) => ({
      sidecar: `${FS_PREFIX}${resolve(folder, `${base}${SIDECAR_SUFFIX}`)}`,
      view: `${FS_PREFIX}${resolve(folder, `${base}${VIEW_SUFFIX}`)}`,
    }))
}

export interface WorkbenchViewEntry {
  /**
   * The address `/@fs/<absolute path>` of the sidecar.
   */
  sidecar: string
  /**
   * The address of the view file, or `null` when the file is missing or refused.
   */
  view: string | null
  /**
   * The reason that `view` is `null`.
   */
  problem?: string
}

/**
 * The entries of the workbench views in the folder, ordered by name: one for each sidecar that the code part holds.
 * An entry has `view: null` and a `problem` when the view file is missing or refused.
 */
export const workbenchViewList = async (folder: string): Promise<WorkbenchViewEntry[]> => {
  const entries: WorkbenchViewEntry[] = []
  for (const name of readdirSync(folder).sort()) {
    if (!name.endsWith(SIDECAR_SUFFIX) || (await viewFileProblem(folder, name)) !== undefined) {
      continue
    }
    const base = name.slice(0, -SIDECAR_SUFFIX.length)
    const viewName = `${base}${VIEW_SUFFIX}`
    const sidecar = `${FS_PREFIX}${resolve(folder, name)}`
    if (!existsSync(resolve(folder, viewName))) {
      entries.push({ sidecar, view: null, problem: `${viewName} does not exist.` })
      continue
    }
    const problem = await viewFileProblem(folder, viewName)
    entries.push(
      problem === undefined ?
        { sidecar, view: `${FS_PREFIX}${resolve(folder, viewName)}` }
      : { sidecar, view: null, problem },
    )
  }
  return entries
}

const pathOf = (source: string, importer: string | undefined) => {
  const clean = source.split('?')[0]
  if (clean.startsWith(`${FS_PREFIX}/`)) {
    return clean.slice(FS_PREFIX.length)
  }
  if (clean.startsWith('.') && importer !== undefined) {
    return resolve(dirname(importer.split('?')[0]), clean)
  }
  return clean.startsWith('/') ? clean : undefined
}

/**
 * Refuses to serve a view code file of the folders that the code part does not hold as state.
 */
export const viewFilesPlugin = (folders: readonly string[], log: (line: string) => void): Plugin => {
  const known = folders.filter((folder) => existsSync(folder)).flatMap((folder) => [folder, realpathSync(folder)])
  return {
    name: 'wishem-view-files',
    enforce: 'pre',
    resolveId: async (source, importer) => {
      const path = pathOf(source, importer)
      if (path === undefined || !known.includes(dirname(path))) {
        return undefined
      }
      const reason = await viewFileProblem(dirname(path), basename(path))
      if (reason !== undefined) {
        log(refusedLine(dirname(path), basename(path), reason))
        throw new Error(`${path} is refused: ${reason}`)
      }
      return undefined
    },
  }
}
