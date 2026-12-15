import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  outsideLinks,
  packageReadPaths,
  scriptPackages,
  type PackageLink,
  type SideReadPaths,
} from '@thrashplay/wishem-scripts/node'

/**
 * The fork options of a process that loads the scripts of a folder.
 */
export interface ScriptProcessOptions {
  /**
   * `--permission`, one `--allow-fs-read=<path>` for each read path, and `--allow-net` for a link or a task process on Node.js 25 or later.
   */
  execArgv: string[]
  /**
   * Empty, or only `SystemRoot` on Windows.
   */
  env: Record<string, string>
  /**
   * The package read paths of the side, or `undefined` for a folder that is not in a project.
   */
  readPaths?: SideReadPaths
}

export interface ScriptProcessContext {
  /**
   * `true` for a product construct process, which serves a link; `false` for a check.
   */
  link: boolean
  /**
   * `true` for a task process: it gets `--allow-net` on Node.js 25 or later with no link. Default: `false`.
   */
  net?: boolean
  /**
   * A second folder of scripts that the process loads. It adds the read paths of the folder and of the package folders
   * of the dependency closure of the package above it.
   */
  builtInScripts?: string | undefined
  /**
   * Default: `process.versions.node`.
   */
  nodeVersion?: string
  /**
   * Default: `process.platform`.
   */
  platform?: NodeJS.Platform
  /**
   * The environment of the parent. Default: `process.env`.
   */
  env?: NodeJS.ProcessEnv
  /**
   * The package.json of construct-manager. Default: the one of this package.
   */
  packageJson?: string
  /**
   * The result of `projectLinks` for the project of the folder, kept for one start. Default: the call walks the folders.
   */
  links?: readonly PackageLink[]
  /**
   * `true`: the slot read paths of the closure of the side. Else `<side>/node_modules` and `node_modules/.pnpm`.
   */
  slots?: boolean
  /**
   * For tests: the `limit` of `packageReadPaths`.
   */
  readPathsLimit?: number
}

/**
 * The links that give no package (`outsideLinks`) of the project of a scripts folder, or `undefined` for a folder that is not in a project.
 * One start calls it once and gives the result as `links` to each process that it starts.
 */
export const projectLinks = (folder: string | undefined): PackageLink[] | undefined => {
  const packages = folder === undefined ? undefined : scriptPackages(folder)
  return packages === undefined ? undefined : outsideLinks(packages.root)
}

/**
 * Finds the package.json of `name` as seen from the package.json at `from`, or `undefined`.
 */
const findDependency = (name: string, from: string): string | undefined => {
  try {
    return findPackageJSON(name, pathToFileURL(from).href)
  } catch {
    return undefined
  }
}

const readDependencies = (packageJson: string): string[] | undefined => {
  const parsed = JSON.parse(readFileSync(packageJson, 'utf8')) as { dependencies?: Record<string, string> }
  return parsed.dependencies === undefined ? undefined : Object.keys(parsed.dependencies)
}

/**
 * Each `node_modules` folder that holds `folder`, the nearest first.
 */
const enclosingNodeModules = (folder: string): string[] => {
  const found: string[] = []
  for (let current = dirname(folder); current !== dirname(current); current = dirname(current)) {
    if (basename(current) === 'node_modules') {
      found.push(current)
    }
  }
  return found
}

/**
 * The real path of `path`, or its absolute path when it does not exist.
 */
const realPathOf = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

/**
 * The real folders of this package and of each package of the closure of its `dependencies`. The walk ignores other dependency fields.
 * A package in a `node_modules` folder with no `dependencies` field (the installed workbench, or a third-party package of the checkout) adds each `node_modules` folder that holds it, so a hoisted dependency is readable.
 */
const packageFolders = (packageJson: string | undefined): string[] => {
  const own = packageJson ?? findPackageJSON('..', import.meta.url)
  if (own === undefined) {
    throw new Error('The package.json of @thrashplay/wishem-construct-manager was not found.')
  }
  const folders = new Set<string>()
  const queue = [realpathSync(own)]
  for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
    const folder = dirname(current)
    if (folders.has(folder)) {
      continue
    }
    folders.add(folder)
    const names = readDependencies(current)
    if (names === undefined) {
      enclosingNodeModules(folder).forEach((nodeModules) => folders.add(nodeModules))
      continue
    }
    for (const name of names) {
      const found = findDependency(name, current)
      if (found !== undefined) {
        queue.push(realpathSync(found))
      }
    }
  }
  return [...folders]
}

/**
 * The nearest package.json at or above `folder`, or `undefined`.
 */
const packageJsonAbove = (folder: string): string | undefined => {
  for (let current = folder; ; current = dirname(current)) {
    const file = join(current, 'package.json')
    if (existsSync(file)) {
      return file
    }
    if (current === dirname(current)) {
      return undefined
    }
  }
}

/**
 * The read paths of a built-in scripts folder: the folder, and the package folders of the closure of its package.
 */
const builtInPaths = (folder: string): string[] => {
  const real = realPathOf(folder)
  const own = packageJsonAbove(real)
  return [real, ...(own === undefined ? [] : packageFolders(own))]
}

/**
 * Makes the fork options of a process that loads the scripts of `folder` with the permission model.
 * The read paths come from the real folders of the packages at each call.
 * A scripts folder of a project (`<root>/product/scripts` or `<root>/workbench/scripts`) adds the package read paths of its side.
 */
export const scriptProcessOptions = (
  folder: string | undefined,
  context: ScriptProcessContext,
): ScriptProcessOptions => {
  const major = Number((context.nodeVersion ?? process.versions.node).split('.')[0])
  const paths = new Set(packageFolders(context.packageJson))
  if (context.builtInScripts !== undefined) {
    builtInPaths(context.builtInScripts).forEach((path) => paths.add(path))
  }
  let readPaths: SideReadPaths | undefined
  if (folder !== undefined) {
    paths.add(realPathOf(folder))
    const packages = scriptPackages(folder)
    if (packages !== undefined) {
      readPaths = packageReadPaths(packages, context.links, {
        all: context.slots !== true,
        ...(context.readPathsLimit === undefined ? {} : { limit: context.readPathsLimit }),
      })
      readPaths.paths.forEach((path) => paths.add(path))
    }
  }
  const execArgv = ['--permission', ...[...paths].map((path) => `--allow-fs-read=${path}`)]
  if ((context.link || context.net === true) && major >= 25) {
    execArgv.push('--allow-net')
  }
  const parent = context.env ?? process.env
  const systemRoot = parent.SystemRoot
  const env: Record<string, string> =
    (context.platform ?? process.platform) === 'win32' && systemRoot !== undefined ? { SystemRoot: systemRoot } : {}
  return { execArgv, env, ...(readPaths === undefined ? {} : { readPaths }) }
}
