import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { needsDist } from './packages.js'
import type { ArchivePackage } from './packages.js'

/**
 * The fields of `package.json` that the copy keeps. The copy has no dependency field and no script.
 */
const KEPT_FIELDS = ['name', 'version', 'type', 'exports', 'bin', 'engines', 'private', 'license'] as const

/**
 * The files and folders that a package reads at run time, besides `package.json`, `dist/`, and `src/`.
 */
const RUNTIME_FILES: Readonly<Record<string, readonly string[]>> = {
  '@thrashplay/wishem-workbench': ['model', 'scripts'],
  '@thrashplay/wishem-renderer-godot': ['godot', 'docker'],
  '@thrashplay/wishem-agent': ['guide', 'project-guide', 'prompt'],
  '@thrashplay/wishem-image-pipeline': ['stages'],
  '@thrashplay/wishem-windows-export': ['shell'],
  '@thrashplay/wishem-workbench-app': ['index.html', 'vite.config.ts', 'vite.config.d'],
}

const TEST_FILE = /\.test\.(?:d\.)?[cm]?[jt]sx?(?:\.map)?$/

/**
 * A moved file or a temporary file of the code storage: `.<name>.<8 hex>.wishem-old` or `.<name>.<8 hex>.tmp`.
 */
const STORAGE_FILE = /^\..+\.[0-9a-f]{8}\.(?:wishem-old|tmp)$/

/**
 * Excludes the folder `.wishem/` and the files of the code storage from a copied folder.
 */
export const withoutStorageFiles = (source: string) =>
  basename(source) !== '.wishem' && !STORAGE_FILE.test(basename(source))

/**
 * Excludes the test files and the folder `tests/` of a copied folder, and the files of the code storage.
 */
const withoutTests = (source: string) =>
  !TEST_FILE.test(source) && basename(source) !== 'tests' && withoutStorageFiles(source)

const copyIfExists = async (from: string, to: string) => {
  if (existsSync(from)) {
    await cp(from, to, { recursive: true, filter: withoutTests })
  }
}

/**
 * Writes the manifest of the copy of a package.
 */
export const copyManifest = async (entry: ArchivePackage, to: string) => {
  const manifest = JSON.parse(await readFile(join(entry.folder, 'package.json'), 'utf8')) as Record<string, unknown>
  const kept = Object.fromEntries(KEPT_FIELDS.flatMap((field) => (field in manifest ? [[field, manifest[field]]] : [])))
  await writeFile(join(to, 'package.json'), `${JSON.stringify(kept, null, 2)}\n`)
}

/**
 * Copies a package into `to`: the manifest, `dist/`, `src/`, and the run-time files of the table.
 */
export const copyPackage = async (entry: ArchivePackage, to: string) => {
  await mkdir(to, { recursive: true })
  await copyManifest(entry, to)
  const dist = needsDist(entry.manifest) ? ['dist'] : []
  for (const name of [...dist, 'src', ...(RUNTIME_FILES[entry.name] ?? [])]) {
    await copyIfExists(join(entry.folder, name), join(to, name))
  }
}
