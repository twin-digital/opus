import { existsSync } from 'node:fs'
import { cp, copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { writeArchive, writeNotices } from '@thrashplay/wishem-product-build'
import { copyPackage } from './copy-rules.js'
import { checkBuilt, collectPackages, LAUNCHER_PACKAGES, readManifest, resolveDependencies } from './packages.js'
import type { ArchivePackage } from './packages.js'
import { buildStartScript } from './start-script.js'
import { WorkbenchArchiveError } from './workbench-archive-error.js'
import type { WorkbenchArchiveErrorReason } from './workbench-archive-error.js'

export { WorkbenchArchiveError }
export type { WorkbenchArchiveErrorReason }

export interface WorkbenchArchiveOptions {
  /**
   * A version such as `0.1.0`.
   */
  version: string
  /**
   * The folder of the archive. The writer makes it when it does not exist.
   */
  out: string
  log?: (line: string) => void
}

export interface WorkbenchArchive {
  /**
   * `<out>/wishem-workbench-<version>.tgz`
   */
  archive: string
  /**
   * The names of the Wishem packages in the archive.
   */
  packages: readonly string[]
  /**
   * The third-party packages with their exact versions.
   */
  dependencies: Readonly<Record<string, string>>
}

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

const NOTICE = `Wishem.
All rights reserved.

npm installs the other packages that the workbench uses from the npm registry. Each of them has its own licence.
`

const NO_THIRD_PARTY_NOTE = `This archive holds no third-party package.
npm installs the third-party packages that the workbench uses from the npm registry. Each of them has its own licence.
`

const APP = '@thrashplay/wishem-workbench-app'

const defaultRoot = resolve(import.meta.dirname, '..', '..')

/**
 * Writes `wishem-workbench-<version>.tgz`: the npm package `@thrashplay/wishem` with the Wishem packages in it.
 */
export const writeWorkbenchArchive = (options: WorkbenchArchiveOptions): Promise<WorkbenchArchive> =>
  writeWorkbenchArchiveFrom(defaultRoot, options)

/**
 * `writeWorkbenchArchive` for the folder `root` of a launcher package. The tests use it with a fixture.
 */
export const writeWorkbenchArchiveFrom = async (
  root: string,
  options: WorkbenchArchiveOptions,
  launcherPackages: readonly string[] = LAUNCHER_PACKAGES,
): Promise<WorkbenchArchive> => {
  const { version, log = () => undefined } = options
  const out = resolve(options.out)
  if (!VERSION.test(version)) {
    throw new WorkbenchArchiveError('version', `wishem: --version must be a version such as 0.1.0, not "${version}"`)
  }
  const archive = join(out, `wishem-workbench-${version}.tgz`)
  if (existsSync(archive)) {
    throw new WorkbenchArchiveError('exists', `wishem: ${archive} exists`)
  }

  const launcher: ArchivePackage = { name: '@thrashplay/wishem', folder: root, manifest: await readManifest(root) }
  const packages = await collectPackages(root, launcherPackages)
  checkBuilt([launcher, ...packages])
  const dependencies = await resolveDependencies([launcher, ...packages])

  const staging = await mkdtemp(join(tmpdir(), 'wishem-archive-'))
  try {
    const top = join(staging, `wishem-workbench-${version}`)
    await mkdir(top)
    await cp(join(root, 'bin'), join(top, 'bin'), { recursive: true })
    await cp(join(root, 'dist'), join(top, 'dist'), { recursive: true })
    for (const entry of packages) {
      await copyPackage(entry, join(top, 'node_modules', entry.name))
    }
    const app = packages.find((entry) => entry.name === APP)
    if (app !== undefined) {
      await buildStartScript(app.folder, join(top, 'node_modules', APP, 'scripts'))
    }
    const manifest = {
      name: '@thrashplay/wishem',
      version,
      private: true,
      type: 'module',
      bin: { wishem: 'bin/wishem.js' },
      engines: { node: '>=26' },
      dependencies: {
        ...dependencies,
        ...Object.fromEntries(packages.map((entry) => [entry.name, entry.manifest.version])),
      },
      bundleDependencies: packages.map((entry) => entry.name),
    }
    await writeFile(join(top, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    await writeNotices(top, [], { notice: NOTICE, noThirdPartyNote: NO_THIRD_PARTY_NOTE })
    await copyFile(join(root, '..', 'docs', 'designer-guide.md'), join(top, 'GUIDE.md'))
    await mkdir(out, { recursive: true })
    await writeArchive(top, archive)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
  log(`wishem: archive at ${archive}`)
  return { archive, packages: packages.map((entry) => entry.name), dependencies }
}
