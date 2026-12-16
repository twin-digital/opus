import type { Dirent } from 'node:fs'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageNameProblem, type InstalledVersions } from '@thrashplay/wishem-core'

export { packageNameOf } from './package-name.js'

/**
 * The side of a project that a scripts folder belongs to.
 */
export type ScriptSide = 'product' | 'workbench'

/**
 * The packages that the scripts of one side can import.
 */
export interface ScriptPackages {
  /**
   * The root of the project.
   */
  root: string
  side: ScriptSide
  /**
   * The scripts folder.
   */
  folder: string
  /**
   * The names in `dependencies` of `<side>/package.json`.
   */
  dependencies: readonly string[]
  /**
   * The names in `devDependencies` of `<side>/package.json`.
   */
  devDependencies: readonly string[]
  otherSide: ScriptSide
  /**
   * The names in `dependencies` and `devDependencies` of the other side.
   */
  other: readonly string[]
}

/**
 * A link of a `node_modules` folder that leaves the project.
 */
export interface PackageLink {
  /**
   * The path of the link below the root of the project, with `/`.
   */
  path: string
  /**
   * The real path that the link leads to.
   */
  target: string
  /**
   * The side of the link. `undefined` for a link in `node_modules/.pnpm`.
   */
  side: ScriptSide | undefined
}

const SIDES: readonly ScriptSide[] = ['product', 'workbench']

const isSide = (name: string): name is ScriptSide => SIDES.includes(name as ScriptSide)

/**
 * The names of one list of a `package.json`. A file that is missing or not valid gives `undefined` or `[]`.
 */
const readLists = (file: string): { dependencies: string[]; devDependencies: string[] } | undefined => {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { dependencies: [], devDependencies: [] }
  }
  const names = (field: string): string[] => {
    const list = (parsed as Record<string, unknown> | null)?.[field]
    return typeof list === 'object' && list !== null && !Array.isArray(list) ? Object.keys(list) : []
  }
  return { dependencies: names('dependencies'), devDependencies: names('devDependencies') }
}

/**
 * The packages of the side of a scripts folder `<root>/<side>/scripts` of a project, or `undefined`.
 * A project has `<root>/pnpm-workspace.yaml` and `<root>/<side>/package.json`. A `package.json` that is not valid JSON gives empty lists.
 */
export const scriptPackages = (scriptsFolder: string): ScriptPackages | undefined => {
  const folder = resolve(scriptsFolder)
  const sideFolder = dirname(folder)
  const side = basename(sideFolder)
  if (basename(folder) !== 'scripts' || !isSide(side)) {
    return undefined
  }
  const root = dirname(sideFolder)
  if (!existsSync(join(root, 'pnpm-workspace.yaml'))) {
    return undefined
  }
  const own = readLists(join(sideFolder, 'package.json'))
  if (own === undefined) {
    return undefined
  }
  const otherSide: ScriptSide = side === 'product' ? 'workbench' : 'product'
  const other = readLists(join(root, otherSide, 'package.json'))
  return {
    root,
    side,
    folder,
    dependencies: own.dependencies,
    devDependencies: own.devDependencies,
    otherSide,
    other: [...new Set([...(other?.dependencies ?? []), ...(other?.devDependencies ?? [])])],
  }
}

const realPathOrUndefined = (path: string): string | undefined => {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

const pnpmFolder = (root: string) => join(root, 'node_modules', '.pnpm')

/**
 * The real path of the virtual store, also when it does not exist.
 */
const realPnpm = (root: string): string =>
  realPathOrUndefined(pnpmFolder(root)) ?? join(realPathOrUndefined(root) ?? resolve(root), 'node_modules', '.pnpm')

const isLink = (path: string): boolean => {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

/**
 * The real path of the link at `path`, or `undefined` when `path` is not a link.
 */
const linkTarget = (path: string): string | undefined => {
  try {
    if (!lstatSync(path).isSymbolicLink()) {
      return undefined
    }
    return realPathOrUndefined(path) ?? resolve(dirname(path), readlinkSync(path))
  } catch {
    return undefined
  }
}

/**
 * Lists each link that gives no package: a link at `<side>/node_modules`, `<root>/node_modules`, or `node_modules/.pnpm` (at any target, also inside the project),
 * and each link below them whose real path is not below the real path of `node_modules/.pnpm`.
 * A link whose real path is `node_modules/.pnpm` itself is skipped.
 * The walk goes through the real folders at any depth. It follows no link, and it does not walk below a link at a package folder.
 */
export const outsideLinks = (root: string): PackageLink[] => {
  const pnpm = realPnpm(root)
  const pnpmPath = pnpmFolder(root)
  const links: PackageLink[] = []
  const add = (path: string, target: string, side: ScriptSide | undefined) => {
    links.push({ path: relative(root, path).split(sep).join('/'), target, side })
  }
  const check = (path: string, side: ScriptSide | undefined) => {
    const target = linkTarget(path)
    if (target !== undefined && target !== pnpm && !target.startsWith(pnpm + sep)) {
      add(path, target, side)
    }
  }
  const walk = (folder: string, side: ScriptSide | undefined) => {
    let entries: Dirent[]
    try {
      if (!lstatSync(folder).isDirectory()) {
        return
      }
      entries = readdirSync(folder, { withFileTypes: true }).sort((a, b) =>
        a.name < b.name ? -1
        : a.name > b.name ? 1
        : 0,
      )
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(folder, entry.name)
      if (entry.isSymbolicLink()) {
        check(path, side)
      } else if (entry.isDirectory()) {
        walk(path, side)
      }
    }
  }
  const visit = (folder: string, side: ScriptSide | undefined) => {
    const target = linkTarget(folder)
    if (target === undefined) {
      walk(folder, side)
    } else {
      add(folder, target, side)
    }
  }
  for (const side of SIDES) {
    visit(join(root, side, 'node_modules'), side)
  }
  const rootModules = join(root, 'node_modules')
  const rootTarget = linkTarget(rootModules)
  if (rootTarget === undefined) {
    visit(pnpmPath, undefined)
  } else {
    add(rootModules, rootTarget, undefined)
  }
  return links
}

/**
 * The line that the launcher prints for a link out of the project.
 */
export const linkWarning = (link: PackageLink): string =>
  `wishem: warning: the link ${link.path} leads to ${link.target}, which is outside the project. ` +
  (link.side === undefined ?
    'The scripts of the project import no package.'
  : `The scripts of ${link.side}/ import no package.`)

const isBelow = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + sep)

/**
 * True when a read of `path` gives a file of the root, of `product/model`, or of `workbench/`, or of a folder above them.
 */
const leadsToModel = (path: string, root: string): boolean => {
  const real = realPathOrUndefined(root) ?? resolve(root)
  const model = join(real, 'product', 'model')
  return isBelow(real, path) || isBelow(join(real, 'workbench'), path) || isBelow(model, path) || isBelow(path, model)
}

/**
 * The longest text of the slot flags `--allow-fs-read=<slot>` of a side, with one space between flags.
 */
export const READ_PATHS_LIMIT = 24_000

/**
 * The package read paths of one side.
 */
export interface SideReadPaths {
  /**
   * Real paths for `--allow-fs-read`: `<side>/node_modules`, then each slot folder or `node_modules/.pnpm`.
   */
  readonly paths: readonly string[]
  /**
   * The real slot folders `.pnpm/<slot>/node_modules` of the closure. Empty with `all`.
   */
  readonly slots: ReadonlySet<string>
  /**
   * `true` when `paths` holds `node_modules/.pnpm`: the option `all`, or slot flags longer than the limit.
   */
  readonly all: boolean
  /**
   * The line to print when the slot flags are longer than the limit.
   */
  readonly warning?: string
}

/**
 * The `node_modules` folder of the slot of a package folder: one level up, or two for a scoped package.
 */
const slotModulesOf = (packageFolder: string): string => {
  const parent = dirname(packageFolder)
  return basename(parent).startsWith('@') ? dirname(parent) : parent
}

/**
 * The package read paths of a side: `<side>/node_modules` and the slot folder of each package of `sidePackageFolders`.
 * Gives none when `outsideLinks` lists a link for the side or in `.pnpm`, or when a path leads to the root, to `product/model`, or to `workbench/`.
 * `links` is a result of `outsideLinks(root)` that the caller keeps for one start. Default: the call walks the folders.
 * The option `all` gives `node_modules/.pnpm` in place of the slot folders. So do slot flags longer than `limit`, with a `warning`.
 */
export const packageReadPaths = (
  packages: ScriptPackages,
  links?: readonly PackageLink[],
  options: { limit?: number; all?: boolean } = {},
): SideReadPaths => {
  const { root, side } = packages
  const none: SideReadPaths = { paths: [], slots: new Set(), all: false }
  if ((links ?? outsideLinks(root)).some((link) => link.side === undefined || link.side === side)) {
    return none
  }
  const existing = (paths: string[]) =>
    paths.map(realPathOrUndefined).filter((path): path is string => path !== undefined)
  const sideModules = existing([join(root, side, 'node_modules')])
  const folders = options.all === true ? new Set<string>() : sidePackageFolders(root, side)
  const slots = [...new Set([...folders].map(slotModulesOf))].sort()
  const flagsLength = slots.map((slot) => `--allow-fs-read=${slot}`).join(' ').length
  const tooLong = flagsLength > (options.limit ?? READ_PATHS_LIMIT)
  const all = options.all === true || tooLong
  const paths = [...sideModules, ...(all ? existing([pnpmFolder(root)]) : slots)]
  if (paths.some((path) => leadsToModel(path, root))) {
    return none
  }
  const result = { paths, slots: new Set(all ? [] : slots), all }
  if (!tooLong) {
    return result
  }
  const warning =
    `wishem: warning: the scripts of ${side}/ use ${String(folders.size)} packages, which are too many read paths ` +
    'for the command line. They read each package of node_modules/.pnpm.'
  return { ...result, warning }
}

/**
 * The sorted names of the packages of the side whose slot folder `granted` does not hold. With `granted.all`, none.
 * Call `outsideLinks` before this function.
 */
export const missingPackages = (packages: ScriptPackages, granted: SideReadPaths): string[] => {
  if (granted.all) {
    return []
  }
  const names = [...sidePackageFolders(packages.root, packages.side)]
    .filter((folder) => !granted.slots.has(slotModulesOf(folder)))
    .map((folder) => relative(slotModulesOf(folder), folder).split(sep).join('/'))
  return [...new Set(names)].sort()
}

/**
 * The versions of the packages that `<side>/node_modules` links, by name. Record it at the start of a process.
 */
export const linkedVersions = (packages: ScriptPackages): Readonly<Record<string, string>> =>
  installedVersions(packages.root)[packages.side]

/**
 * The versions that `recordLinkedVersions` saw first for the names that `atStart` lacks, by `atStart` object.
 */
const firstSeen = new WeakMap<object, Map<string, string>>()

/**
 * Sets the base version of each package that `<side>/node_modules` links and `atStart` lacks, at its first record
 * for the same `atStart` object. A base that exists does not change. Gives the linked versions that it read.
 */
export const recordLinkedVersions = (
  packages: ScriptPackages,
  atStart: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> => {
  const linked = linkedVersions(packages)
  const seen = firstSeen.get(atStart) ?? new Map<string, string>()
  firstSeen.set(atStart, seen)
  for (const [name, version] of Object.entries(linked)) {
    if (!Object.hasOwn(atStart, name) && !seen.has(name)) {
      seen.set(name, version)
    }
  }
  return linked
}

/**
 * The sorted names of the packages of the side that need a new process: `missingPackages`, and each package that
 * `<side>/node_modules` links with a version that differs from `atStart`.
 * For a name that `atStart` lacks, the base is the first record of the name for the same `atStart` object.
 * Call `outsideLinks` before this function.
 */
export const packagesForNewProcess = (
  packages: ScriptPackages,
  granted: SideReadPaths,
  atStart: Readonly<Record<string, string>>,
): string[] => {
  const linked = recordLinkedVersions(packages, atStart)
  const baseOf = (name: string) => (Object.hasOwn(atStart, name) ? atStart[name] : firstSeen.get(atStart)?.get(name))
  // Node.js keeps the real path of a package link, so only a new process loads a changed version.
  const changed = Object.entries(linked)
    .filter(([name, version]) => baseOf(name) !== version)
    .map(([name]) => name)
  return [...new Set([...missingPackages(packages, granted), ...changed])].sort()
}

/**
 * Makes `<root>/product/node_modules`, `<root>/workbench/node_modules`, and `<root>/node_modules/.pnpm` when they do not exist.
 * A link is left as it is, and no folder is made below a link at `<root>/node_modules`.
 */
export const ensurePackageFolders = (root: string): void => {
  const rootModulesIsLink = isLink(join(root, 'node_modules'))
  for (const folder of [
    join(root, 'product', 'node_modules'),
    join(root, 'workbench', 'node_modules'),
    pnpmFolder(root),
  ]) {
    if (!isLink(folder) && !(rootModulesIsLink && folder === pnpmFolder(root))) {
      mkdirSync(folder, { recursive: true })
    }
  }
}

/**
 * The real path of the virtual store. A process with the slot read paths cannot read `node_modules/.pnpm`,
 * so the path then comes from the real path of `<side>/node_modules`.
 */
const readableStore = (root: string): string | undefined => {
  const direct = realPathOrUndefined(pnpmFolder(root))
  if (direct !== undefined) {
    return direct
  }
  for (const side of SIDES) {
    const modules = realPathOrUndefined(join(root, side, 'node_modules'))
    if (modules !== undefined) {
      return pnpmFolder(dirname(dirname(modules)))
    }
  }
  return undefined
}

/**
 * True when the real path `real` is strictly below `<store>/<slot>/node_modules/`.
 */
const isInSlot = (store: string, real: string): boolean => {
  const parts = real.slice(store.length + sep.length).split(sep)
  return real.startsWith(store + sep) && parts.length >= 3 && parts[1] === 'node_modules'
}

/**
 * Tells if `folder` is a package folder of the virtual store: strictly below `<root>/node_modules/.pnpm/<slot>/node_modules/`, with a `package.json`.
 * The store is the real path of `<root>/node_modules/.pnpm`. When `<root>/node_modules` or `node_modules/.pnpm` is a link, the store can be outside the project.
 * `outsideLinks` lists such a link and stops a build first, and `packageReadPaths` gives no read path for it. A caller calls `outsideLinks` before it uses this function.
 */
export const isStorePackageFolder = (root: string, folder: string): boolean => {
  try {
    const real = realpathSync(folder)
    const store = readableStore(root)
    return store !== undefined && isInSlot(store, real) && existsSync(join(real, 'package.json'))
  } catch {
    return false
  }
}

/**
 * The real paths of the links in a `node_modules` folder, also in its `@scope` folders.
 */
const linkedFolders = (modules: string): string[] => {
  const found: string[] = []
  const scan = (folder: string, scoped: boolean) => {
    let entries: Dirent[]
    try {
      entries = readdirSync(folder, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(folder, entry.name)
      if (entry.isSymbolicLink()) {
        const real = realPathOrUndefined(path)
        if (real !== undefined) {
          found.push(real)
        }
      } else if (!scoped && entry.isDirectory() && entry.name.startsWith('@')) {
        scan(path, true)
      }
    }
  }
  scan(modules, false)
  return found
}

/**
 * The folders that `isPackage` accepts, from the links of `<side>/node_modules` and of the slot of each accepted folder.
 */
const walkSide = (root: string, side: ScriptSide, isPackage: (real: string) => boolean): ReadonlySet<string> => {
  const folders = new Set<string>()
  const visit = (modules: string) => {
    for (const real of linkedFolders(modules)) {
      if (folders.has(real) || !isPackage(real)) {
        continue
      }
      folders.add(real)
      visit(slotModulesOf(real))
    }
  }
  visit(join(root, side, 'node_modules'))
  return folders
}

/**
 * The real folders of the packages that the scripts of a side can reach: the packages that `<side>/node_modules` links,
 * and the packages that each of them links in its slot, again for each folder that is added.
 * A folder is a package only when it is a package folder of the virtual store. A link out of the store is not followed.
 * A link at `<root>/node_modules` or `node_modules/.pnpm` is refused by `outsideLinks` first. Call `outsideLinks` before this function.
 */
export const sidePackageFolders = (root: string, side: ScriptSide): ReadonlySet<string> =>
  walkSide(root, side, (real) => isStorePackageFolder(root, real))

/**
 * As `sidePackageFolders`, but reads no target of a link, so it also gives a folder that the process cannot read.
 * A slot folder that the process cannot read gives no links.
 */
export const linkedPackageFolders = (root: string, side: ScriptSide): ReadonlySet<string> => {
  const store = readableStore(root)
  return walkSide(root, side, (real) => store !== undefined && isInSlot(store, real))
}

/**
 * The folder of the package of a path: the part up to the segment after the last `node_modules` segment
 * (two segments for a scope). A `file://` URL gives a path. A path with no such package gives `undefined`.
 */
export const packageFolderOf = (path: string): string | undefined => {
  const plain = path.startsWith('file://') ? fileURLToPath(path) : path
  const segments = plain.split(sep)
  const at = segments.lastIndexOf('node_modules')
  const name = segments.at(at + 1)
  if (at < 0 || name === undefined || name === '') {
    return undefined
  }
  const length = name.startsWith('@') ? at + 3 : at + 2
  return length > segments.length || segments[length - 1] === '' ? undefined : segments.slice(0, length).join(sep)
}

/**
 * A text that changes with each install: `mtimeMs` and size of `node_modules/.pnpm/lock.yaml`, or `undefined`.
 */
export const packagesStamp = (packages: ScriptPackages): string | undefined => {
  try {
    const { mtimeMs, size } = statSync(join(pnpmFolder(packages.root), 'lock.yaml'))
    return `${String(mtimeMs)}:${String(size)}`
  } catch {
    return undefined
  }
}

/**
 * The names of the entries of a `node_modules` folder and of its `@scope` folders.
 */
const moduleNames = (modules: string): string[] => {
  const names: string[] = []
  const list = (folder: string): Dirent[] => {
    try {
      return readdirSync(folder, { withFileTypes: true })
    } catch {
      return []
    }
  }
  for (const entry of list(modules)) {
    if (entry.name.startsWith('@')) {
      names.push(...list(join(modules, entry.name)).map((inner) => `${entry.name}/${inner.name}`))
    } else {
      names.push(entry.name)
    }
  }
  return names
}

/**
 * The versions of the packages that `<side>/node_modules` of each side holds, by name.
 * The names come from the folders: the walk skips each name that `packageNameProblem` refuses.
 * An entry gives no version when it is not a package folder of the virtual store, or when its `package.json` has no version text.
 * The walk reads only `<side>/node_modules/<name>/package.json`.
 */
export const installedVersions = (root: string): InstalledVersions => {
  const read = (side: ScriptSide): Record<string, string> => {
    const modules = join(root, side, 'node_modules')
    const versions: Record<string, string> = {}
    for (const name of moduleNames(modules)) {
      const folder = join(modules, name)
      if (packageNameProblem(name) !== undefined || !isStorePackageFolder(root, folder)) {
        continue
      }
      try {
        const { version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { version?: unknown }
        if (typeof version === 'string') {
          versions[name] = version
        }
      } catch {
        // No version for an entry that cannot be read.
      }
    }
    return versions
  }
  return { product: read('product'), workbench: read('workbench') }
}
