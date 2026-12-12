import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { isBytesHash } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { assetValues, parseAssetFileMap } from './asset-files.js'
import { contentHash } from './content-hash.js'

const MAP_FILE = 'asset-files.json'

/**
 * The asset files of each hash of an asset value of the model, in the order of `asset-files.json`. Leaves out an
 * entry with a refused path. Gives an empty map when the map file does not exist or is not correct.
 */
export const assetFilesByHash = async (
  folder: string,
  model: Model,
): Promise<ReadonlyMap<string, readonly string[]>> => {
  const files = new Map<string, string[]>()
  const text = await readFile(path.join(folder, MAP_FILE), 'utf8').catch(() => undefined)
  if (text === undefined) {
    return files
  }
  const values = assetValues(model)
  const entries = parseAssetFileMap(text, values) ?? []
  for (const entry of entries) {
    const value = values.find(
      (item) => item.asset === entry.asset && item.component === entry.component && item.field === entry.field,
    )
    if (value !== undefined) {
      files.set(value.hash, [...(files.get(value.hash) ?? []), entry.path])
    }
  }
  return files
}

/**
 * The bytes of a file, only when their content hash is `hash`. Gives `undefined` when the file does not exist or
 * holds other bytes. Rejects for each other read error.
 */
export const readVerified = async (file: string, hash: string): Promise<Uint8Array | undefined> => {
  let content: Buffer
  try {
    content = await readFile(file)
  } catch (error) {
    const { code } = error as { code?: string }
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return undefined
    }
    throw error
  }
  const data = new Uint8Array(content)
  return contentHash(data) === hash ? data : undefined
}

export interface ModelBytesReaderOptions {
  /**
   * The model folder.
   */
  folder: string
  model: Model
  /**
   * A folder with one file for each hash, named with the hash. Default: none.
   */
  bytesFolder?: string
  /**
   * The hash of each asset file by path, as `readModelBytes` finds them, also with no map entry. Default: none.
   */
  files?: ReadonlyMap<string, string>
}

/**
 * Makes a reader for the bytes of a hash: each asset file of the map for the hash, then each file of `files` for the
 * hash, then `<bytesFolder>/<hash>`. Each call reads and checks the files again.
 */
export const createModelBytesReader = async ({
  folder,
  model,
  bytesFolder,
  files: found,
}: ModelBytesReaderOptions): Promise<(hash: string) => Promise<Uint8Array | undefined>> => {
  const files = await assetFilesByHash(folder, model)
  return async (hash) => {
    for (const file of files.get(hash) ?? []) {
      const data = await readVerified(path.join(folder, file), hash)
      if (data !== undefined) {
        return data
      }
    }
    for (const [file, held] of found ?? []) {
      if (held === hash) {
        const data = await readVerified(path.join(folder, file), hash)
        if (data !== undefined) {
          return data
        }
      }
    }
    if (bytesFolder === undefined || !isBytesHash(hash)) {
      return undefined
    }
    return readVerified(path.join(bytesFolder, hash), hash)
  }
}

/**
 * Reads the first byte file of a hash whose bytes agree with it.
 */
export { readByteFile } from './byte-files.js'
