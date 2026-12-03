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

/** The side of a project that a scripts folder belongs to. */
export type ScriptSide = 'product' | 'workbench'

/** The packages that the scripts of one side can import. */
export interface ScriptPackages {
  /** The root of the project. */
  root: string
  side: ScriptSide
  /** The scripts folder. */
  folder: string
  /** The names in `dependencies` of `<side>/package.json`. */
  dependencies: readonly string[]
  /** The names in `devDependencies` of `<side>/package.json`. */
  devDependencies: readonly string[]
  otherSide: ScriptSide
  /** The names in `dependencies` and `devDependencies` of the other side. */
  other: readonly string[]
}

/** A link of a `node_modules` folder that leaves the project. */
export interface PackageLink {
  /** The path of the link below the root of the project, with `/`. */
  path: string
  /** The real path that the link leads to. */
  target: string
  /** The side of the link. `undefined` for a link in `node_modules/.pnpm`. */
  side: ScriptSide | undefined
}

const SIDES: readonly ScriptSide[] = ['product', 'workbench']

const isSide = (name: string): name is ScriptSide => SIDES.includes(name as ScriptSide)

/** The names of one list of a `package.json`. A file that is missing or not valid gives `undefined` or `[]`. */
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

/** The package name of a bare specifier: the first segment, or two for `@scope/name`. */
export const packageNameOf = (specifier: string): string => {
  const segments = specifier.split('/')
  return specifier.startsWith('@') ? segments.slice(0, 2).join('/') : (segments[0] ?? specifier)
}

const realPathOrUndefined = (path: string): string | undefined => {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

const pnpmFolder = (root: string) => join(root, 'node_modules', '.pnpm')

/** The real path of the virtual store, also when it does not exist. */
const realPnpm = (root: string): string =>
  realPathOrUndefined(pnpmFolder(root)) ?? join(realPathOrUndefined(root) ?? resolve(root), 'node_modules', '.pnpm')

const listFolder = (folder: string): string[] => {
  try {
    return readdirSync(folder).sort()
  } catch {
    return []
  }
}

const isFolder = (path: string): boolean => {
  try {
    return lstatSync(path).isDirectory()
  } catch {
    return false
  }
}

const isLink = (path: string): boolean => {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

/** The entries of a `node_modules` folder, and the entries inside each real `@scope` folder and each real folder named with a dot. */
const packageEntries = (nodeModules: string): string[] =>
  listFolder(nodeModules).flatMap((name) => {
    const path = join(nodeModules, name)
    return (name.startsWith('@') || name.startsWith('.')) && isFolder(path) ?
        [path, ...listFolder(path).map((inner) => join(path, inner))]
      : [path]
  })

/** The real path of the link at `path`, or `undefined` when `path` is not a link. */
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
 * Lists each link that leaves the project: a link in `<side>/node_modules` (also in a folder `@scope` or a folder named with a dot,
 * for example `.bin`), in `node_modules/.pnpm/node_modules`, in the `node_modules` folder of each slot of `node_modules/.pnpm`,
 * and a link at the level of a slot. It also lists a link at `<side>/node_modules`, `node_modules/.pnpm`,
 * `node_modules/.pnpm/node_modules`, and `<slot>/node_modules`.
 * A link is outside when its real path is not below the real path of `node_modules/.pnpm`.
 * A link at `<side>/node_modules` or at `node_modules/.pnpm` is outside when its real path is not below the real path of the root.
 */
export const outsideLinks = (root: string): PackageLink[] => {
  const pnpm = realPnpm(root)
  const realRoot = realPathOrUndefined(root) ?? resolve(root)
  const pnpmPath = pnpmFolder(root)
  const slots = listFolder(pnpmPath).filter((name) => name !== 'node_modules')
  const links: PackageLink[] = []
  const check = (path: string, side: ScriptSide | undefined, home: string) => {
    const target = linkTarget(path)
    if (target !== undefined && target !== home && !target.startsWith(home + sep)) {
      links.push({ path: relative(root, path).split(sep).join('/'), target, side })
    }
  }
  const checkEntries = (nodeModules: string, side: ScriptSide | undefined) => {
    for (const path of packageEntries(nodeModules)) {
      check(path, side, pnpm)
    }
  }
  for (const side of SIDES) {
    check(join(root, side, 'node_modules'), side, realRoot)
    checkEntries(join(root, side, 'node_modules'), side)
  }
  check(pnpmPath, undefined, realRoot)
  check(join(pnpmPath, 'node_modules'), undefined, pnpm)
  checkEntries(join(pnpmPath, 'node_modules'), undefined)
  for (const slot of slots) {
    check(join(pnpmPath, slot), undefined, pnpm)
    check(join(pnpmPath, slot, 'node_modules'), undefined, pnpm)
    checkEntries(join(pnpmPath, slot, 'node_modules'), undefined)
  }
  return links
}

/** The line that the launcher prints for a link out of the project. */
export const linkWarning = (link: PackageLink): string =>
  `wishem: warning: the link ${link.path} leads to ${link.target}, which is outside the project. ` +
  (link.side === undefined ?
    'The scripts of the project import no package.'
  : `The scripts of ${link.side}/ import no package.`)

const isBelow = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + sep)

/** True when a read of `path` gives a file of the root, of `product/model`, or of `workbench/`, or of a folder above them. */
const leadsToModel = (path: string, root: string): boolean => {
  const real = realPathOrUndefined(root) ?? resolve(root)
  const model = join(real, 'product', 'model')
  return isBelow(real, path) || isBelow(join(real, 'workbench'), path) || isBelow(model, path) || isBelow(path, model)
}

/**
 * The real paths of `<side>/node_modules` and `node_modules/.pnpm` that exist, for `--allow-fs-read`.
 * Gives none when a link leaves the project (for the side, or in `.pnpm`) or when a path leads to the root, to `product/model`, or to `workbench/`.
 */
export const packageReadPaths = (packages: ScriptPackages): string[] => {
  const { root, side } = packages
  if (outsideLinks(root).some((link) => link.side === undefined || link.side === side)) {
    return []
  }
  const paths = [join(root, side, 'node_modules'), pnpmFolder(root)]
    .map(realPathOrUndefined)
    .filter((path): path is string => path !== undefined)
  return paths.some((path) => leadsToModel(path, root)) ? [] : paths
}

/** Makes `<root>/product/node_modules`, `<root>/workbench/node_modules`, and `<root>/node_modules/.pnpm` when they do not exist. A link is left as it is. */
export const ensurePackageFolders = (root: string): void => {
  for (const folder of [
    join(root, 'product', 'node_modules'),
    join(root, 'workbench', 'node_modules'),
    pnpmFolder(root),
  ]) {
    if (!isLink(folder)) {
      mkdirSync(folder, { recursive: true })
    }
  }
}

/** A text that changes with each install: `mtimeMs` and size of `node_modules/.pnpm/lock.yaml`, or `undefined`. */
export const packagesStamp = (packages: ScriptPackages): string | undefined => {
  try {
    const { mtimeMs, size } = statSync(join(pnpmFolder(packages.root), 'lock.yaml'))
    return `${String(mtimeMs)}:${String(size)}`
  } catch {
    return undefined
  }
}
