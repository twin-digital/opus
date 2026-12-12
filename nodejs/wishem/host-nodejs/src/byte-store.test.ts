import { mkdtemp, readdir, readFile, rm, stat, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { Problem } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { makeMp3, makeOgg, makeWav } from './test/audio.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'

const renames = vi.hoisted(() => [] as { from: string; to: string }[])
const writes = vi.hoisted(() => [] as string[])
const reads = vi.hoisted(() => [] as string[])
const failure = vi.hoisted(() => ({ rename: false }))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    rename: async (from: string, to: string) => {
      renames.push({ from, to })
      if (failure.rename) {
        throw new Error('disk full')
      }
      return actual.rename(from, to)
    },
    readFile: async (file: string, ...rest: unknown[]) => {
      reads.push(file)
      return (actual.readFile as (...args: unknown[]) => Promise<Buffer>)(file, ...rest)
    },
    writeFile: async (file: string, ...rest: unknown[]) => {
      writes.push(file)
      return (actual.writeFile as (...args: unknown[]) => Promise<void>)(file, ...rest)
    },
  }
})

describe('the hidden store', () => {
  let folder: string
  let warnings: Problem[]

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-byte-store-'))
    warnings = []
    renames.length = 0
    writes.length = 0
    reads.length = 0
    failure.rename = false
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const open = () => createByteStore({ folder, onWarning: (problem) => warnings.push(problem) })
  const blobs = () => path.join(folder, '.wishem', 'blobs')

  it('writes .wishem/blobs/<hash> with a temporary file and a rename', async () => {
    const store = open()
    expect(await store.write(RING)).toBe(RING_HASH)
    expect(new Uint8Array(await readFile(path.join(blobs(), RING_HASH)))).toEqual(RING)
    expect(renames).toHaveLength(1)
    expect(renames[0]?.to).toBe(path.join(blobs(), RING_HASH))
    expect(path.dirname(renames[0]?.from ?? '')).toBe(blobs())
    expect(path.basename(renames[0]?.from ?? '').startsWith('.')).toBe(true)
    expect(await readdir(blobs())).toEqual([RING_HASH])
  })

  it('does not write the file again for the same bytes', async () => {
    const store = open()
    await store.write(RING)
    const before = await stat(path.join(blobs(), RING_HASH))
    writes.length = 0
    renames.length = 0
    expect(await store.write(RING)).toBe(RING_HASH)
    expect(writes).toEqual([])
    expect(renames).toEqual([])
    expect((await stat(path.join(blobs(), RING_HASH))).mtimeMs).toBe(before.mtimeMs)
  })

  it('keeps the bytes of an OGG file, an MP3 file, and a WAV file under their hashes', async () => {
    const store = open()
    for (const data of [await makeOgg(), await makeMp3(), makeWav()]) {
      const hash = await store.write(data)
      expect(hash).toBe(contentHash(data))
      expect(await store.read(hash)).toEqual(data)
    }
  })

  it('tells whether the store has a hash', async () => {
    const store = open()
    await store.write(RING)
    expect(await store.has(RING_HASH)).toBe(true)
    expect(await store.has(RING2_HASH)).toBe(false)
    expect(await store.has('../x')).toBe(false)
  })

  it('says that a file outside the blobs folder is not a hash', async () => {
    await mkdir(blobs(), { recursive: true })
    await writeFile(path.join(folder, '.wishem', 'secret'), 'secret')
    const store = open()

    expect(await store.has('../secret')).toBe(false)
    expect(await store.has('..')).toBe(false)
  })

  it('gives each of two writes of the same bytes its own temporary file', async () => {
    const store = open()

    const hashes = await Promise.all([store.write(RING), store.write(RING)])

    expect(hashes).toEqual([RING_HASH, RING_HASH])
    expect(new Set(writes).size).toBe(writes.length)
    expect(await readdir(blobs())).toEqual([RING_HASH])
  })

  it('rejects, and leaves no temporary file, when the rename fails', async () => {
    const store = open()
    failure.rename = true

    await expect(store.write(RING)).rejects.toThrow('disk full')

    expect(await readdir(blobs())).toEqual([])
    expect(await store.has(RING_HASH)).toBe(false)
  })

  it('reads the bytes of a hash', async () => {
    const store = open()
    await store.write(RING2)
    expect(await store.read(RING2_HASH)).toEqual(RING2)
  })

  it('gives undefined for a hash with no file', async () => {
    expect(await open().read(RING_HASH)).toBeUndefined()
    expect(warnings).toEqual([])
  })

  it('gives undefined for a value that is not a content hash, and reads no file', async () => {
    await mkdir(folder, { recursive: true })
    await writeFile(path.join(folder, 'secret'), 'secret')
    const store = open()
    reads.length = 0
    for (const value of ['../../secret', '../../../secret', 'sha256-', '', 'sha256-ABC', `${RING_HASH}/../x`]) {
      expect(await store.read(value)).toBeUndefined()
    }
    expect(reads).toEqual([])
    expect(warnings).toEqual([])
  })

  it('gives a warning and no bytes for a file whose bytes do not agree with its name', async () => {
    await mkdir(blobs(), { recursive: true })
    await writeFile(path.join(blobs(), RING_HASH), RING2)
    const store = open()
    expect(await store.read(RING_HASH)).toBeUndefined()
    expect(warnings).toEqual([
      {
        severity: 'warning',
        message: 'the bytes do not agree with the hash, so they are ignored',
        path: [],
        source: `.wishem/blobs/${RING_HASH}`,
      },
    ])
  })
})
