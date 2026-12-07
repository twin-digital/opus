import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Component, Model, Problem } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BYTE_FILES_FOLDER,
  byteFileHashes,
  byteFileName,
  listByteFiles,
  readByteFile,
  writeByteFile,
} from './byte-files.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { comp } from './test/components.js'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, rename: vi.fn(actual.rename), writeFile: vi.fn(actual.writeFile) }
})

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const H3 = `sha256-${'3'.repeat(64)}`
const H4 = `sha256-${'4'.repeat(64)}`
const H5 = `sha256-${'5'.repeat(64)}`

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const stepType = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
const items = (...hashes: string[]) => hashes.map((hash) => ({ image: hash, notes: {} }))
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const steps = (owner: string, ...hashes: string[]): Component =>
  comp(owner, CT_STEP, { [FLD_IMAGES]: items(...hashes) })

describe('byteFileHashes', () => {
  it('holds the entity value, and the items of an entity and of an asset, and no asset value', () => {
    const model = {
      definitions: [imageType, stepType],
      entities: [{ id: E1, enabled: true, components: [image(E1, H3), steps(E1, H4)] }],
      assets: [
        { id: A1, enabled: true, components: [image(A1, RING_HASH), steps(A1, H5, RING2_HASH)] },
        { id: A2, enabled: true, components: [image(A2, H5)] },
      ],
    } as unknown as Model
    expect([...byteFileHashes(model)].sort()).toEqual([H3, H4, H5, RING2_HASH].sort())
  })

  it('holds a hash one time, and none for a model with no value', () => {
    const same = {
      definitions: [stepType],
      entities: [{ id: E1, enabled: true, components: [steps(E1, H3, H3)] }],
      assets: [],
    } as unknown as Model
    expect([...byteFileHashes(same)]).toEqual([H3])
    expect(byteFileHashes({ definitions: [], entities: [], assets: [] }).size).toBe(0)
  })
})

describe('byteFileName', () => {
  it('gives the hash and the extension of the media type', () => {
    expect(byteFileName(H3, 'image/png')).toBe(`bytes/${H3}.png`)
    expect(byteFileName(H3, 'image/svg+xml')).toBe(`bytes/${H3}.svg`)
    expect(byteFileName(H3, 'application/octet-stream')).toBe(`bytes/${H3}.bin`)
  })
})

describe('the files of bytes/', () => {
  let folder: string

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-byte-files-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const put = async (name: string, data: Uint8Array | string) => {
    await mkdir(path.join(folder, BYTE_FILES_FOLDER), { recursive: true })
    await writeFile(path.join(folder, BYTE_FILES_FOLDER, name), data)
  }

  describe('listByteFiles', () => {
    it('gives an empty map when bytes/ does not exist', async () => {
      expect((await listByteFiles(folder)).size).toBe(0)
    })

    it('skips a name that starts with a dot and a name that is not a hash, and takes each extension', async () => {
      await put(`${H3}.png`, 'a')
      await put(`${H3}.svg`, 'b')
      await put(`.${H4}.png.1a2b3c4d.tmp`, 'c')
      await put('.gitattributes', '* -text\n')
      await put('notes.txt', 'd')
      await put('sha256-short.png', 'e')
      await put(H5, 'f')
      const listed = await listByteFiles(folder)
      expect([...listed]).toEqual([
        [H3, [`bytes/${H3}.png`, `bytes/${H3}.svg`]],
        [H5, [`bytes/${H5}`]],
      ])
    })
  })

  describe('readByteFile', () => {
    it('gives the path and the bytes of a file whose bytes agree', async () => {
      await put(`${RING_HASH}.png`, RING)
      const read = await readByteFile(folder, RING_HASH)
      expect(read?.path).toBe(`bytes/${RING_HASH}.png`)
      expect(read?.data).toEqual(RING)
    })

    it('gives undefined for a hash with no file and for bytes/ that does not exist', async () => {
      expect(await readByteFile(folder, RING_HASH)).toBeUndefined()
      await put(`${H3}.png`, RING)
      expect(await readByteFile(folder, RING_HASH)).toBeUndefined()
    })

    it('skips a file with wrong bytes with a warning, and takes the next file of the hash', async () => {
      await put(`${RING_HASH}.bin`, RING2)
      await put(`${RING_HASH}.png`, RING)
      const warnings: Problem[] = []
      const read = await readByteFile(folder, RING_HASH, (problem) => warnings.push(problem))
      expect(read?.path).toBe(`bytes/${RING_HASH}.png`)
      expect(warnings).toEqual([
        {
          severity: 'warning',
          message: 'the bytes do not agree with the hash, so they are ignored',
          path: [],
          source: `bytes/${RING_HASH}.bin`,
        },
      ])
    })

    it('gives undefined, with a warning, when no file agrees', async () => {
      await put(`${RING_HASH}.png`, RING2)
      const warnings: Problem[] = []
      expect(await readByteFile(folder, RING_HASH, (problem) => warnings.push(problem))).toBeUndefined()
      expect(warnings.map((warning) => warning.source)).toEqual([`bytes/${RING_HASH}.png`])
    })
  })

  describe('writeByteFile', () => {
    it('makes bytes/ and writes the bytes with a temporary file and a rename', async () => {
      vi.mocked(rename).mockClear()
      vi.mocked(writeFile).mockClear()
      const target = path.join(folder, 'bytes', `${RING_HASH}.png`)
      await writeByteFile(folder, `bytes/${RING_HASH}.png`, RING)
      const temporary = vi.mocked(writeFile).mock.calls[0]?.[0]
      expect(temporary).toMatch(new RegExp(`/bytes/\\.${RING_HASH}\\.png\\.[0-9a-f]{8}\\.tmp$`))
      expect(vi.mocked(rename).mock.calls).toEqual([[temporary, target]])
      expect(new Uint8Array(await readFile(target))).toEqual(RING)
      expect(await readdir(path.join(folder, 'bytes'))).toEqual([`${RING_HASH}.png`])
    })

    it('replaces a file, and leaves no temporary file when the write fails', async () => {
      await put(`${RING_HASH}.png`, 'old')
      await writeByteFile(folder, `bytes/${RING_HASH}.png`, RING)
      expect(new Uint8Array(await readFile(path.join(folder, 'bytes', `${RING_HASH}.png`)))).toEqual(RING)
      await mkdir(path.join(folder, 'bytes', 'full.png'))
      await expect(writeByteFile(folder, 'bytes/full.png', RING)).rejects.toThrow()
      expect((await readdir(path.join(folder, 'bytes'))).filter((name) => name.endsWith('.tmp'))).toEqual([])
    })
  })
})
