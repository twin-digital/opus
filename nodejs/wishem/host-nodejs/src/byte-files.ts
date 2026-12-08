import { randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isBytesHash, modelHashes } from '@thrashplay/wishem-core'
import type { Model, Problem } from '@thrashplay/wishem-core'
import { extensionOf } from './asset-files.js'
import { contentHash } from './content-hash.js'

export const BYTE_FILES_FOLDER = 'bytes'

/**
 * The hashes that need a byte file: each item image, and each `bytes` value of an entity.
 */
export const byteFileHashes = (model: Model): ReadonlySet<string> =>
  new Set(
    modelHashes(model)
      .filter((value) => value.item !== undefined || value.list === 'entities')
      .map((value) => value.hash),
  )

/**
 * For example `bytes/sha256-….png`.
 */
export const byteFileName = (hash: string, mediaType: string): string =>
  `${BYTE_FILES_FOLDER}/${hash}${extensionOf(mediaType)}`

/**
 * The hash of a file name of `bytes/`: the text before its first dot. `undefined` for any other name.
 */
export const byteFileHash = (name: string): string | undefined => {
  if (name.startsWith('.')) {
    return undefined
  }
  const hash = name.split('.')[0]
  return isBytesHash(hash) ? hash : undefined
}

/**
 * The sorted names in `bytes/`, or `undefined` when the folder cannot be read.
 */
export const readByteFolder = async (folder: string): Promise<string[] | undefined> =>
  readdir(path.join(folder, BYTE_FILES_FOLDER)).then(
    (names) => names.sort(),
    () => undefined,
  )

/**
 * Groups names of `bytes/` by hash. The paths are relative to the model folder. A name that is not a hash is not in
 * the result.
 */
export const groupByteFiles = (names: readonly string[]): ReadonlyMap<string, readonly string[]> => {
  const groups = new Map<string, string[]>()
  for (const name of [...names].sort()) {
    const hash = byteFileHash(name)
    if (hash !== undefined) {
      groups.set(hash, [...(groups.get(hash) ?? []), `${BYTE_FILES_FOLDER}/${name}`])
    }
  }
  return groups
}

/**
 * The files of `bytes/` whose name is a hash, by hash, sorted by name. The paths are relative to the model folder.
 * Empty when `bytes/` does not exist.
 */
export const listByteFiles = async (folder: string): Promise<ReadonlyMap<string, readonly string[]>> =>
  groupByteFiles((await readByteFolder(folder)) ?? [])

/**
 * Reads the files in order and gives the first whose bytes agree with `hash`. A file with other bytes gives a warning
 * with the path of the file as its source.
 */
export const readFirstByteFile = async (
  folder: string,
  files: readonly string[],
  hash: string,
  onWarning?: (problem: Problem) => void,
): Promise<{ path: string; data: Uint8Array } | undefined> => {
  for (const file of files) {
    const data = await readFile(path.join(folder, file)).then(
      (content) => new Uint8Array(content),
      () => undefined,
    )
    if (data === undefined) {
      continue
    }
    if (contentHash(data) === hash) {
      return { path: file, data }
    }
    onWarning?.({
      severity: 'warning',
      message: 'the bytes do not agree with the hash, so they are ignored',
      path: [],
      source: file,
    })
  }
  return undefined
}

/**
 * The bytes and the path of the first byte file of the hash whose bytes agree with it.
 */
export const readByteFile = async (
  folder: string,
  hash: string,
  onWarning?: (problem: Problem) => void,
): Promise<{ path: string; data: Uint8Array } | undefined> => {
  const files = (await listByteFiles(folder)).get(hash) ?? []
  return readFirstByteFile(folder, files, hash, onWarning)
}

/**
 * Writes the bytes in one step to `file` (relative to the folder). Makes `bytes/`.
 */
export const writeByteFile = async (folder: string, file: string, data: Uint8Array): Promise<void> => {
  const target = path.join(folder, file)
  await mkdir(path.dirname(target), { recursive: true })
  const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${randomBytes(4).toString('hex')}.tmp`)
  try {
    await writeFile(temporary, data)
    await rename(temporary, target)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined)
    throw error
  }
}
