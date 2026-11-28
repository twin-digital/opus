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

/** A workspace package that the archive holds. */
export interface ArchivePackage {
  name: string
  folder: string
  manifest: Manifest
}

export const readManifest = async (folder: string): Promise<Manifest> =>
  JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as Manifest

const isWorkspaceRange = (range: string) => range.startsWith('workspace:')

/** The packages that the launcher uses at run time: the closure of the workspace dependencies of `root`. */
export const collectPackages = async (root: string): Promise<ArchivePackage[]> => {
  const found = new Map<string, ArchivePackage>()
  const visit = async (folder: string) => {
    const manifest = await readManifest(folder)
    for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
      if (!isWorkspaceRange(range) || found.has(name)) {
        continue
      }
      const dependencyFolder = realpathSync(join(folder, 'node_modules', name))
      found.set(name, { name, folder: dependencyFolder, manifest: await readManifest(dependencyFolder) })
      await visit(dependencyFolder)
    }
  }
  await visit(root)
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** A package with an entry point has a `dist/` folder. */
export const needsDist = (manifest: Manifest) => manifest.exports !== undefined || manifest.bin !== undefined

export const checkBuilt = (packages: readonly ArchivePackage[]) => {
  for (const entry of packages) {
    if (needsDist(entry.manifest) && !existsSync(join(entry.folder, 'dist'))) {
      throw new WorkbenchArchiveError('not-built', `wishem: ${entry.name} is not built. Run pnpm build first.`)
    }
  }
}

/** The exact version of each third-party package that the packages need, as the checkout resolves it. */
export const resolveDependencies = async (packages: readonly ArchivePackage[]): Promise<Record<string, string>> => {
  const versions = new Map<string, { version: string; owner: string }>()
  for (const entry of packages) {
    for (const [name, range] of Object.entries(entry.manifest.dependencies ?? {})) {
      if (isWorkspaceRange(range)) {
        continue
      }
      const resolved = (await readManifest(join(entry.folder, 'node_modules', name))).version
      const known = versions.get(name)
      if (known !== undefined && known.version !== resolved) {
        throw new WorkbenchArchiveError(
          'version-conflict',
          `wishem: ${name} has two versions: ${known.version} (${known.owner}) and ${resolved} (${entry.name})`,
        )
      }
      versions.set(name, { version: resolved, owner: entry.name })
    }
  }
  return Object.fromEntries(
    [...versions].sort(([a], [b]) => a.localeCompare(b)).map(([name, { version }]) => [name, version]),
  )
}
