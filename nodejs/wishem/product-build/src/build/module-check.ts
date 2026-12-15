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

const SCRIPTS_PACKAGE = /^(.*\/node_modules\/@thrashplay\/wishem-scripts)\//

interface Manifest {
  exports?: Record<string, { import?: { import?: unknown } } | null>
  dependencies?: Record<string, string>
}

const manifestOf = (folder: string): Manifest | undefined => {
  try {
    return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Manifest
  } catch {
    return undefined
  }
}

const rootEntry = (folder: string): string | undefined => {
  const entry = manifestOf(folder)?.exports?.['.']?.import?.import
  return typeof entry === 'string' ? entry : undefined
}

const RELATIVE_IMPORT = /^\s*(?:import|export)\b[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm

/**
 * The files that a file of a built package imports or re-exports by a relative specifier.
 */
const relativeImports = (file: string): string[] => {
  try {
    const text = readFileSync(file, 'utf8')
    return [...text.matchAll(RELATIVE_IMPORT)].map((match) => join(dirname(file), match[1]))
  } catch {
    return []
  }
}

/**
 * The real folder of the package `name` as Node.js finds it from `folder`.
 */
const dependencyFolder = (name: string, folder: string): string | undefined => {
  for (let current = folder; ; current = dirname(current)) {
    const found = join(current, 'node_modules', name)
    if (existsSync(join(found, 'package.json'))) {
      return real(found)
    }
    if (dirname(current) === current) {
      return undefined
    }
  }
}

/**
 * The dependency closure of the root entry of a scripts package: the files of the package that the root entry reaches,
 * and the folders of the packages of the closure of its `dependencies`.
 */
interface Closure {
  files: ReadonlySet<string>
  packages: ReadonlySet<string>
}

const scriptsClosure = (folder: string): Closure => {
  const entry = rootEntry(folder)
  // A Set also gives the items that the loop adds.
  const files = new Set(entry === undefined ? [] : [join(folder, entry)])
  for (const file of files) {
    relativeImports(file).forEach((imported) => files.add(imported))
  }
  const packages = new Set([folder])
  for (const from of packages) {
    for (const name of Object.keys(manifestOf(from)?.dependencies ?? {})) {
      const found = dependencyFolder(name, from)
      if (found !== undefined) {
        packages.add(found)
      }
    }
  }
  packages.delete(folder)
  return { files, packages }
}

/**
 * The closures of the scripts packages of the builder: each package of a path below the `node_modules` of the project
 * root. A copy of the package in another `node_modules` folder is not the package of the builder.
 */
const scriptsClosures = (paths: readonly string[], root: string): Closure[] => {
  const folders = new Set(paths.flatMap((path) => SCRIPTS_PACKAGE.exec(path)?.[1] ?? []))
  return [...folders].filter((folder) => isBelow(folder, join(root, 'node_modules'))).map(scriptsClosure)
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
 * and that is not a script, a module of the dependency closure of the root entry of `@thrashplay/wishem-scripts`, a file of the views folder, or (not for the page bundle) a file of a product package.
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
  const cleaned = ids.map(cleanModuleId)
  const closures = scriptsClosures(cleaned.map(real), sources.root)
  return cleaned.find((id) => {
    const path = real(id)
    if (page && isAbsolute(id) && !isBelow(path, sources.root) && !isBelow(path, wishem)) {
      return true
    }
    if (!guarded.some((folder) => isBelow(path, folder))) {
      return false
    }
    if (closures.some(({ files, packages }) => files.has(path) || [...packages].some((f) => isBelow(path, f)))) {
      return false
    }
    if (isBelow(path, sources.scripts) || (views !== undefined && isBelow(path, views))) {
      return false
    }
    return page || ![...sources.packages].some((folder) => isBelow(path, folder))
  })
}
