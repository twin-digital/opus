import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, sep } from 'node:path'
import { isBelow } from './product-sources.js'
import type { ProductSources } from './product-sources.js'

const WORKBENCH = /\/(?:nodejs\/wishem\/|node_modules\/@thrashplay\/wishem-)(?:workbench|workbench-app|command)\//
const CONSTRUCT_MANAGER =
  /\/(?:nodejs\/wishem\/|node_modules\/@thrashplay\/wishem-)construct-manager\/(?:src|dist)\/(.+)$/
const ALLOWED_CONSTRUCT_MANAGER =
  /^(?:product-construct|ids|child-ended|reaper|task-process|task-process-child|script-process|process-bytes|secret-guard)\.(?:ts|js)$/

/**
 * Removes the plugin mark of a module ID: a leading NUL and a query.
 */
export const cleanModuleId = (id: string): string => id.replace(/^\0/, '').replace(/\?.*$/, '')

/**
 * Gives the first module ID that is a module of the workbench, or undefined.
 */
export const findWorkbenchModule = (ids: readonly string[]): string | undefined =>
  ids.map(cleanModuleId).find((id) => {
    if (WORKBENCH.test(id) || id.includes('/node_modules/vite/')) {
      return true
    }
    const manager = CONSTRUCT_MANAGER.exec(id)
    return manager !== null && !ALLOWED_CONSTRUCT_MANAGER.test(manager[1])
  })

export const workbenchModuleLine = (id: string): string =>
  `wishem: the build holds ${id}, which is not part of a product`

const real = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

const SCRIPTS_PACKAGE = /^(.*\/node_modules\/@thrashplay\/wishem-scripts)\/(.+)$/

const rootEntry = (folder: string): string | undefined => {
  try {
    const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
      exports?: Record<string, { import?: { import?: unknown } } | null>
    }
    const entry = manifest.exports?.['.']?.import?.import
    return typeof entry === 'string' ? entry.replace(/^\.\//, '') : undefined
  } catch {
    return undefined
  }
}

/**
 * True for the root entry of the scripts package of the builder, below the `node_modules` of the project root.
 * A copy of the package in another `node_modules` folder is not the package of the builder.
 */
const isScriptsRootEntry = (path: string, root: string): boolean => {
  const match = SCRIPTS_PACKAGE.exec(path)
  if (match === null || !isBelow(match[1], join(root, 'node_modules'))) {
    return false
  }
  return rootEntry(match[1]) === match[2]
}

/**
 * The root of Wishem: the `node_modules` folder that holds the `@thrashplay/wishem` package of the real path of this package.
 * This folder holds the dependencies that npm hoists next to the package.
 * Else the folder above the first `node_modules` segment,
 * else the folder with `pnpm-workspace.yaml` above it.
 */
export const wishemRoot = (here: string = real(import.meta.dirname)): string => {
  const segments = here.split(sep)
  const at = segments.indexOf('node_modules')
  if (at > 0) {
    const scoped = segments[at + 1] === '@thrashplay' && segments[at + 2] === 'wishem'
    return segments.slice(0, scoped ? at + 1 : at).join(sep)
  }
  for (let folder = here; dirname(folder) !== folder; folder = dirname(folder)) {
    if (existsSync(join(folder, 'pnpm-workspace.yaml'))) {
      return folder
    }
  }
  return here
}

export interface ProjectModuleOptions {
  /**
   * The product views folder.
   */
  views?: string | undefined
  /**
   * True for the page bundle: no module of a product package, and no absolute module outside the project and Wishem.
   */
  page?: boolean | undefined
  /**
   * The root of Wishem. Default: `wishemRoot()`.
   */
  wishemRoot?: string | undefined
}

/**
 * Gives the first module ID whose real path is below `<root>/product`, `<root>/workbench`, or `<root>/node_modules/.pnpm`
 * and that is not a script, the root entry of `@thrashplay/wishem-scripts`, a file of the views folder, or (not for the page bundle) a file of a product package.
 * For the page bundle, also gives an absolute ID that is below neither the project nor Wishem.
 */
export const findProjectModule = (
  ids: readonly string[],
  sources: ProductSources,
  options: ProjectModuleOptions = {},
): string | undefined => {
  const page = options.page === true
  const views = options.views === undefined ? undefined : real(options.views)
  const wishem = page ? (options.wishemRoot ?? wishemRoot()) : ''
  const guarded = [
    join(sources.root, 'product'),
    join(sources.root, 'workbench'),
    join(sources.root, 'node_modules', '.pnpm'),
  ]
  return ids.map(cleanModuleId).find((id) => {
    const path = real(id)
    if (page && isAbsolute(id) && !isBelow(path, sources.root) && !isBelow(path, wishem)) {
      return true
    }
    if (!guarded.some((folder) => isBelow(path, folder))) {
      return false
    }
    if (isScriptsRootEntry(path, sources.root)) {
      return false
    }
    if (isBelow(path, sources.scripts) || (views !== undefined && isBelow(path, views))) {
      return false
    }
    return page || ![...sources.packages].some((folder) => isBelow(path, folder))
  })
}
