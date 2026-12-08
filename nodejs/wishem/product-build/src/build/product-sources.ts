import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageFolderOf, scriptPackages, sidePackageFolders } from '@thrashplay/wishem-scripts/node'
import type { Plugin } from 'vite'
import { folderName } from './notices.js'
import { printable } from './package-line.js'

/**
 * The folders that a product build can bundle, as real paths.
 */
export interface ProductSources {
  root: string
  scripts: string
  packages: ReadonlySet<string>
}

/**
 * An import that a guard refused. `packageFolder` is the folder of the package of the importer, or `undefined` for a script.
 */
export interface ImportRefusal {
  importer: string
  specifier: string
  packageFolder: string | undefined
}

const SCRIPTS_PACKAGE = '@thrashplay/wishem-scripts'
const BUILDER_FILE = fileURLToPath(import.meta.url)

const real = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/**
 * Removes the query of a module ID.
 */
const withoutQuery = (id: string): string => id.replace(/\?.*$/, '')

/**
 * True when `path` is `folder` or is below it.
 */
export const isBelow = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + sep)

const isBelowAny = (path: string, folders: Iterable<string>): boolean => {
  for (const folder of folders) {
    if (isBelow(path, folder)) {
      return true
    }
  }
  return false
}

/**
 * The folders of the product of a scripts folder `<root>/product/scripts`, as real paths, or `undefined` outside a
 * project and for the scripts of the workbench side.
 */
export const productSources = (scriptsFolder: string): ProductSources | undefined => {
  const found = scriptPackages(scriptsFolder)
  if (found?.side !== 'product') {
    return undefined
  }
  return {
    root: real(found.root),
    scripts: real(found.folder),
    packages: sidePackageFolders(found.root, 'product'),
  }
}

/**
 * The line for a bundle error that did not resolve `@thrashplay/wishem-scripts` because `<root>/product/scripts` is
 * not in a project, else `undefined`.
 */
export const notProjectLine = (scriptsFolder: string, error: unknown): string | undefined => {
  const side = dirname(resolve(scriptsFolder))
  if (basename(resolve(scriptsFolder)) !== 'scripts' || basename(side) !== 'product') {
    return undefined
  }
  if (!(error instanceof Error && error.message.includes(`failed to resolve import "${SCRIPTS_PACKAGE}"`))) {
    return undefined
  }
  const root = dirname(side)
  const missing = ['pnpm-workspace.yaml', 'product/package.json'].find((file) => !existsSync(join(root, file)))
  return missing === undefined ? undefined : `wishem: ${root} is not a Wishem project: ${missing} does not exist`
}

const readManifest = (folder: string): { name?: unknown; version?: unknown } => {
  try {
    return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name?: unknown; version?: unknown }
  } catch {
    return {}
  }
}

/**
 * The name of the package in a folder, else the base name of the folder.
 */
const packageName = (folder: string): string => {
  const { name } = readManifest(folder)
  return typeof name === 'string' ? name : folderName(folder)
}

/**
 * The version of the package in a folder, else `(no version)`.
 */
const packageVersion = (folder: string): string => {
  const { version } = readManifest(folder)
  return typeof version === 'string' ? version : '(no version)'
}

/**
 * The line of the spec for a refused import.
 */
export const refusalLine = (refusal: ImportRefusal, sources: ProductSources): string => {
  if (refusal.packageFolder !== undefined) {
    const label = `${printable(packageName(refusal.packageFolder))} ${printable(packageVersion(refusal.packageFolder))}`
    return `wishem: the package ${label} imports ${printable(refusal.specifier)}, which is not a file of a product package`
  }
  const file = printable(relative(sources.scripts, real(refusal.importer)).split(sep).join('/'))
  return `wishem: the product script ${file} imports ${printable(refusal.specifier)}, which is not a file of the product scripts folder or of a product package`
}

/**
 * The line of the spec for a view that imports a product package.
 */
export const viewRefusalLine = (refusal: ImportRefusal, views: string): string => {
  const file = printable(relative(real(views), real(refusal.importer)).split(sep).join('/'))
  const name = printable(refusal.packageFolder === undefined ? refusal.specifier : packageName(refusal.packageFolder))
  return `wishem: the view ${file} imports the package ${name}; a view cannot use a product package`
}

/**
 * The guard of `construct.mjs`. An import of a product script or of a file of a product package resolves only to a
 * Node.js module, a virtual module, a file of a product package, or (for a script) a file of the scripts folder.
 * The exact specifier `@thrashplay/wishem-scripts` resolves for a script to the root entry of the builder. A package
 * gets no such resolution. Any other import gives an entry in `refusals` and stops the bundle.
 */
export const productImportsPlugin = (sources: ProductSources, refusals: ImportRefusal[]): Plugin => ({
  name: 'wishem-product-imports',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (importer === undefined) {
      return null
    }
    const importerPath = real(withoutQuery(importer))
    const fromScript = isBelow(importerPath, sources.scripts)
    if (!fromScript && !isBelowAny(importerPath, sources.packages)) {
      return null
    }
    const refuse = (): never => {
      refusals.push({ importer: importerPath, specifier: source, packageFolder: packageFolderOf(importerPath) })
      return this.error(`wishem: the import ${source} of ${importerPath} is not a file of a product package`)
    }
    if (source === SCRIPTS_PACKAGE) {
      return fromScript ? this.resolve(source, BUILDER_FILE, { ...options, skipSelf: true }) : refuse()
    }
    if (source.includes('?')) {
      return refuse()
    }
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
    if (resolved === null) {
      return null
    }
    const { id } = resolved
    if (resolved.external) {
      return isBuiltin(id) ? resolved : refuse()
    }
    if (id.startsWith('\0')) {
      return resolved
    }
    if (id.includes('?')) {
      return refuse()
    }
    const path = real(id)
    return isBelowAny(path, sources.packages) || (fromScript && isBelow(path, sources.scripts)) ? resolved : refuse()
  },
})

/**
 * The guard of the page bundle. A view cannot import a module of a product package or of `product/node_modules`.
 * Such an import gives an entry in `refusals` and stops the bundle.
 */
export const viewImportsPlugin = (sources: ProductSources, views: string, refusals: ImportRefusal[]): Plugin => {
  const viewsPath = real(views)
  const productModules = join(sources.root, 'product', 'node_modules')
  return {
    name: 'wishem-view-imports',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (importer === undefined || !isBelow(real(withoutQuery(importer)), viewsPath)) {
        return null
      }
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (resolved === null || resolved.id.startsWith('\0')) {
        return resolved
      }
      const path = real(withoutQuery(resolved.id))
      if (isBelowAny(path, sources.packages) || isBelow(path, productModules)) {
        refusals.push({
          importer: real(withoutQuery(importer)),
          specifier: source,
          packageFolder: packageFolderOf(path),
        })
        return this.error(`wishem: the view ${importer} imports the package of ${path}`)
      }
      return resolved
    },
  }
}
