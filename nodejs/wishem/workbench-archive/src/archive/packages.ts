import { existsSync, realpathSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { WorkbenchArchiveError } from './workbench-archive-error.js'

export interface Manifest {
  name: string
  version: string
  dependencies?: Record<string, string>
  [field: string]: unknown
}

/**
 * A workspace package that the archive holds.
 */
export interface ArchivePackage {
  name: string
  folder: string
  manifest: Manifest
}

export const readManifest = async (folder: string): Promise<Manifest> =>
  JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as Manifest

const isWorkspaceRange = (range: string) => range.startsWith('workspace:')

/**
 * The Wishem packages that the launcher imports. The archive holds their closure.
 */
export const LAUNCHER_PACKAGES: readonly string[] = [
  '@thrashplay/wishem-command',
  '@thrashplay/wishem-product-build',
  '@thrashplay/wishem-workbench',
  '@thrashplay/wishem-workbench-app',
]

/**
 * The closure of the workspace dependencies of `start`, each of them a dependency of `root`.
 */
export const collectPackages = async (root: string, start: readonly string[]): Promise<ArchivePackage[]> => {
  const found = new Map<string, ArchivePackage>()
  const add = async (name: string, from: string) => {
    if (found.has(name)) {
      return
    }
    const folder = realpathSync(join(from, 'node_modules', name))
    found.set(name, { name, folder, manifest: await readManifest(folder) })
    for (const [dependency, range] of Object.entries((await readManifest(folder)).dependencies ?? {})) {
      if (isWorkspaceRange(range)) {
        await add(dependency, folder)
      }
    }
  }
  for (const name of start) {
    await add(name, root)
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * A package with an entry point has a `dist/` folder.
 */
export const needsDist = (manifest: Manifest) => manifest.exports !== undefined || manifest.bin !== undefined

export const checkBuilt = (packages: readonly ArchivePackage[]) => {
  for (const entry of packages) {
    if (needsDist(entry.manifest) && !existsSync(join(entry.folder, 'dist'))) {
      throw new WorkbenchArchiveError('not-built', `wishem: ${entry.name} is not built. Run pnpm build first.`)
    }
  }
}

/**
 * The type packages that the code check of `owner` reads. The owner lists them in `devDependencies`.
 * The archive gives each of them an exact version, as the folder of the owner resolves it.
 */
export const TYPE_PACKAGES = {
  owner: '@thrashplay/wishem-agent',
  names: ['@types/react', '@types/react-dom'],
} as const

/**
 * The exact version of each third-party package that the packages need, as the checkout resolves it.
 */
export const resolveDependencies = async (packages: readonly ArchivePackage[]): Promise<Record<string, string>> => {
  const versions = new Map<string, { version: string; owner: string }>()
  const record = (name: string, resolved: string, owner: string) => {
    const known = versions.get(name)
    if (known !== undefined && known.version !== resolved) {
      throw new WorkbenchArchiveError(
        'version-conflict',
        `wishem: ${name} has two versions: ${known.version} (${known.owner}) and ${resolved} (${owner})`,
      )
    }
    versions.set(name, { version: resolved, owner })
  }
  for (const entry of packages) {
    const names = Object.entries(entry.manifest.dependencies ?? {})
      .filter(([, range]) => !isWorkspaceRange(range))
      .map(([name]) => name)
    if (entry.name === TYPE_PACKAGES.owner) {
      names.push(...TYPE_PACKAGES.names)
    }
    for (const name of names) {
      record(name, (await readManifest(join(entry.folder, 'node_modules', name))).version, entry.name)
    }
  }
  return Object.fromEntries(
    [...versions].sort(([a], [b]) => a.localeCompare(b)).map(([name, { version }]) => [name, version]),
  )
}
