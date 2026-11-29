import { randomBytes } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { isBytesHash } from '@thrashplay/wishem-core'
import type { Problem } from '@thrashplay/wishem-core'

import { contentHash } from './describe-bytes.js'

export interface ByteStoreOptions {
  /** The model folder. */
  folder: string
  /** Called when a file of the hidden store does not agree with its name. */
  onWarning?: (problem: Problem) => void
}

export interface ByteStore {
  /** Writes the bytes in one step to `.wishem/blobs/<hash>`, unless the file exists. Gives the hash. */
  write(data: Uint8Array): Promise<string>
  /** The bytes of a hash, or `undefined` when there is no correct file. */
  read(hash: string): Promise<Uint8Array | undefined>
  /** Whether `.wishem/blobs/<hash>` exists. */
  has(hash: string): Promise<boolean>
}

const BLOBS = path.join('.wishem', 'blobs')

/** The hidden store of one model folder: a local cache of bytes by content hash. It never changes a file. */
export const createByteStore = ({ folder, onWarning }: ByteStoreOptions): ByteStore => {
  const blobs = path.join(folder, BLOBS)

  const has = async (hash: string) => {
    if (!isBytesHash(hash)) {
      return false
    }
    try {
      await access(path.join(blobs, hash))
      return true
    } catch {
      return false
    }
  }

  const write = async (data: Uint8Array) => {
    const hash = contentHash(data)
    if (await has(hash)) {
      return hash
    }
    await mkdir(blobs, { recursive: true })
    const target = path.join(blobs, hash)
    const temporary = path.join(blobs, `.${hash}.${randomBytes(4).toString('hex')}.tmp`)
    try {
      await writeFile(temporary, data)
      await rename(temporary, target)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      throw error
    }
    return hash
  }

  const read = async (hash: string) => {
    if (!isBytesHash(hash)) {
      return undefined
    }
    let data: Uint8Array
    try {
      data = new Uint8Array(await readFile(path.join(blobs, hash)))
    } catch {
      return undefined
    }
    if (contentHash(data) !== hash) {
      onWarning?.({
        severity: 'warning',
        message: 'the bytes do not agree with the hash, so they are ignored',
        path: [],
        source: path.posix.join('.wishem', 'blobs', hash),
      })
      return undefined
    }
    return data
  }

  return { write, read, has }
}
