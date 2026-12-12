import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assetFilesByHash, createModelBytesReader, readVerified } from './model-files.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const mapEntry = (assetId: string, assetPath: string) => ({
  path: assetPath,
  asset: assetId,
  component: cid(assetId, CT_IMG),
  field: FLD_BYTES,
})
const FLD_SECOND = 'fld_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const COMP_A = 'c_00000000-0000-4000-8000-0000000000a1'
const COMP_B = 'c_00000000-0000-4000-8000-0000000000b2'
const twoFieldType = {
  id: CT_IMG,
  label: 'Image',
  fields: [
    { id: FLD_BYTES, label: 'first', type: 'bytes' },
    { id: FLD_SECOND, label: 'second', type: 'bytes' },
  ],
}
const modelOf = (assets: [string, string][], entityHash?: string): Model =>
  ({
    definitions: [imageType],
    entities:
      entityHash === undefined ?
        []
      : [{ id: E1, enabled: true, components: [comp(E1, CT_IMG, { [FLD_BYTES]: entityHash })] }],
    assets: assets.map(([id, hash]) => ({ id, enabled: true, components: [comp(id, CT_IMG, { [FLD_BYTES]: hash })] })),
  }) as unknown as Model

describe('model-files', () => {
  let folder: string
  let bytesFolder: string

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-model-files-'))
    bytesFolder = path.join(folder, 'bytes')
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const put = async (name: string, data: Uint8Array | string) => {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true })
    await writeFile(path.join(folder, name), data)
  }
  const writeMap = (entries: unknown[]) => put('asset-files.json', JSON.stringify({ files: entries }))

  describe('assetFilesByHash', () => {
    it('gives the asset file of a hash', async () => {
      await writeMap([mapEntry(A1, 'assets/ring.png')])

      const files = await assetFilesByHash(folder, modelOf([[A1, RING_HASH]]))

      expect([...files]).toEqual([[RING_HASH, ['assets/ring.png']]])
    })

    it('leaves out an entry with a refused path and gives the path of the good entry', async () => {
      await writeMap([mapEntry(A1, 'assets/a\\b.png'), mapEntry(A2, 'assets/ring2.png')])

      const files = await assetFilesByHash(
        folder,
        modelOf([
          [A1, RING_HASH],
          [A2, RING2_HASH],
        ]),
      )

      expect([...files]).toEqual([[RING2_HASH, ['assets/ring2.png']]])
    })

    it('gives each file of one hash, in the order of the map', async () => {
      await writeMap([mapEntry(A2, 'assets/b.png'), mapEntry(A1, 'assets/a.png')])

      const files = await assetFilesByHash(
        folder,
        modelOf([
          [A1, RING_HASH],
          [A2, RING_HASH],
        ]),
      )

      expect(files.get(RING_HASH)).toEqual(['assets/b.png', 'assets/a.png'])
    })

    it('uses the hash of the value of the model, not the hash of the file', async () => {
      await writeMap([mapEntry(A1, 'assets/ring.png')])

      const files = await assetFilesByHash(folder, modelOf([[A1, RING2_HASH]]))

      expect([...files.keys()]).toEqual([RING2_HASH])
    })

    it('gives no entry for a hash of an entity, also when the map names the entity', async () => {
      await writeMap([mapEntry(A1, 'assets/ring.png'), mapEntry(E1, 'assets/entity.png')])

      const files = await assetFilesByHash(folder, modelOf([[A1, RING_HASH]], RING2_HASH))

      expect(files.has(RING2_HASH)).toBe(false)
    })

    it('keeps the files of two components of one asset apart', async () => {
      const model = {
        definitions: [imageType],
        entities: [],
        assets: [
          {
            id: A1,
            enabled: true,
            components: [
              { id: COMP_A, type: CT_IMG, enabled: true, fields: { [FLD_BYTES]: RING_HASH } },
              { id: COMP_B, type: CT_IMG, enabled: true, fields: { [FLD_BYTES]: RING2_HASH } },
            ],
          },
        ],
      } as unknown as Model
      const entry = (component: string, assetPath: string) => ({
        path: assetPath,
        asset: A1,
        component,
        field: FLD_BYTES,
      })
      await writeMap([entry(COMP_A, 'assets/a.png'), entry(COMP_B, 'assets/b.png')])

      const files = await assetFilesByHash(folder, model)

      expect([...files]).toEqual([
        [RING_HASH, ['assets/a.png']],
        [RING2_HASH, ['assets/b.png']],
      ])
    })

    it('keeps the files of two fields of one component apart', async () => {
      const model = {
        definitions: [twoFieldType],
        entities: [],
        assets: [
          {
            id: A1,
            enabled: true,
            components: [
              { id: COMP_A, type: CT_IMG, enabled: true, fields: { [FLD_BYTES]: RING_HASH, [FLD_SECOND]: RING2_HASH } },
            ],
          },
        ],
      } as unknown as Model
      const entry = (field: string, assetPath: string) => ({ path: assetPath, asset: A1, component: COMP_A, field })
      await writeMap([entry(FLD_BYTES, 'assets/a.png'), entry(FLD_SECOND, 'assets/b.png')])

      const files = await assetFilesByHash(folder, model)

      expect([...files]).toEqual([
        [RING_HASH, ['assets/a.png']],
        [RING2_HASH, ['assets/b.png']],
      ])
    })

    it('gives an empty map for no map file', async () => {
      expect((await assetFilesByHash(folder, modelOf([[A1, RING_HASH]]))).size).toBe(0)
    })

    it.each(['not json', '{"files":5}', '[]', JSON.stringify({ files: [{ path: '../x', asset: A1 }] })])(
      'gives an empty map for a map that is not correct: %s',
      async (text) => {
        await put('asset-files.json', text)

        expect((await assetFilesByHash(folder, modelOf([[A1, RING_HASH]]))).size).toBe(0)
      },
    )
  })

  describe('readVerified', () => {
    it('gives the bytes of a file with the hash', async () => {
      await put('a.png', RING)

      expect(await readVerified(path.join(folder, 'a.png'), RING_HASH)).toEqual(RING)
    })

    it('gives undefined for a file with a different hash', async () => {
      await put('a.png', RING2)

      expect(await readVerified(path.join(folder, 'a.png'), RING_HASH)).toBeUndefined()
    })

    it('gives undefined for no file, and for a path below a file', async () => {
      await put('a.png', RING)

      expect(await readVerified(path.join(folder, 'none.png'), RING_HASH)).toBeUndefined()
      expect(await readVerified(path.join(folder, 'a.png', 'b'), RING_HASH)).toBeUndefined()
    })

    it('rejects for a folder in place of a file', async () => {
      await mkdir(path.join(folder, 'dir'))

      await expect(readVerified(path.join(folder, 'dir'), RING_HASH)).rejects.toMatchObject({ code: 'EISDIR' })
    })
  })

  describe('createModelBytesReader', () => {
    it('gives the bytes of an asset file', async () => {
      await put('assets/ring.png', RING)
      await writeMap([mapEntry(A1, 'assets/ring.png')])

      const read = await createModelBytesReader({ folder, model: modelOf([[A1, RING_HASH]]) })

      expect(await read(RING_HASH)).toEqual(RING)
      expect(await read(RING2_HASH)).toBeUndefined()
    })

    it('skips a changed first file and gives the second file of the hash', async () => {
      await put('assets/a.png', RING2)
      await put('assets/b.png', RING)
      await writeMap([mapEntry(A1, 'assets/a.png'), mapEntry(A2, 'assets/b.png')])

      const read = await createModelBytesReader({
        folder,
        model: modelOf([
          [A1, RING_HASH],
          [A2, RING_HASH],
        ]),
      })

      expect(await read(RING_HASH)).toEqual(RING)
    })

    it('gives a file of `files` that the map does not name, only with the right bytes', async () => {
      await put('assets/renamed.png', RING)
      await put('assets/other.png', RING2)

      const read = await createModelBytesReader({
        folder,
        model: modelOf([[A1, RING_HASH]]),
        files: new Map([
          ['assets/other.png', RING_HASH],
          ['assets/renamed.png', RING_HASH],
        ]),
      })

      expect(await read(RING_HASH)).toEqual(RING)
      expect(await read(RING2_HASH)).toBeUndefined()
    })

    it('gives undefined for a changed file', async () => {
      await put('assets/ring.png', RING2)
      await writeMap([mapEntry(A1, 'assets/ring.png')])

      const read = await createModelBytesReader({ folder, model: modelOf([[A1, RING_HASH]]) })

      expect(await read(RING_HASH)).toBeUndefined()
    })

    it('gives undefined for no file', async () => {
      await writeMap([mapEntry(A1, 'assets/ring.png')])

      const read = await createModelBytesReader({ folder, model: modelOf([[A1, RING_HASH]]) })

      expect(await read(RING_HASH)).toBeUndefined()
    })

    it('reads the file at each call', async () => {
      await put('assets/ring.png', RING)
      await writeMap([mapEntry(A1, 'assets/ring.png')])
      const read = await createModelBytesReader({ folder, model: modelOf([[A1, RING_HASH]]) })
      expect(await read(RING_HASH)).toEqual(RING)

      await put('assets/ring.png', RING2)

      expect(await read(RING_HASH)).toBeUndefined()
    })

    it('uses only bytesFolder for no map and for a map that is not correct', async () => {
      await put(`bytes/${RING_HASH}`, RING)
      const model = modelOf([[A1, RING_HASH]])
      const noMap = await createModelBytesReader({ folder, model, bytesFolder })
      await put('asset-files.json', 'not json')
      const badMap = await createModelBytesReader({ folder, model, bytesFolder })

      expect(await noMap(RING_HASH)).toEqual(RING)
      expect(await badMap(RING_HASH)).toEqual(RING)
    })

    it('gives the file of bytesFolder when no asset file has the hash', async () => {
      await put(`bytes/${RING2_HASH}`, RING2)

      const read = await createModelBytesReader({ folder, model: modelOf([]), bytesFolder })

      expect(await read(RING2_HASH)).toEqual(RING2)
    })

    it('gives undefined with no file in bytesFolder, and with no bytesFolder', async () => {
      await put(`bytes/${RING_HASH}`, RING)
      const model = modelOf([])

      const withFolder = await createModelBytesReader({ folder, model, bytesFolder })
      const without = await createModelBytesReader({ folder, model })

      expect(await withFolder(RING2_HASH)).toBeUndefined()
      expect(await without(RING_HASH)).toBeUndefined()
    })

    it('gives undefined for a wrong file in bytesFolder', async () => {
      await put(`bytes/${RING_HASH}`, RING2)

      const read = await createModelBytesReader({ folder, model: modelOf([]), bytesFolder })

      expect(await read(RING_HASH)).toBeUndefined()
    })

    it('does not read a path for a text that is not a hash', async () => {
      await put(`bytes/${RING_HASH}`, RING)
      await put('secret.txt', 'x')
      const read = await createModelBytesReader({ folder, model: modelOf([]), bytesFolder })

      expect(await read('../secret.txt')).toBeUndefined()
      expect(await read('..')).toBeUndefined()
      expect(await read('')).toBeUndefined()
    })

    it('rejects for a folder in place of an asset file, and in place of a file of bytesFolder', async () => {
      await mkdir(path.join(folder, 'assets/ring.png'), { recursive: true })
      await writeMap([mapEntry(A1, 'assets/ring.png')])
      await mkdir(path.join(bytesFolder, RING2_HASH), { recursive: true })

      const read = await createModelBytesReader({ folder, model: modelOf([[A1, RING_HASH]]), bytesFolder })

      await expect(read(RING_HASH)).rejects.toMatchObject({ code: 'EISDIR' })
      await expect(read(RING2_HASH)).rejects.toMatchObject({ code: 'EISDIR' })
    })
  })

  it('imports image-size through no module', async () => {
    const src = path.dirname(fileURLToPath(import.meta.url))
    const seen = new Set<string>()
    const specifiers: string[] = []
    const visit = async (file: string): Promise<void> => {
      if (seen.has(file)) {
        return
      }
      seen.add(file)
      const text = await readFile(file, 'utf8')
      for (const match of text.matchAll(/^(?:import|export)(?!\s+type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
        specifiers.push(match[1])
        if (match[1].startsWith('.')) {
          await visit(path.join(path.dirname(file), match[1].replace(/\.js$/, '.ts')))
        }
      }
    }
    await visit(path.join(src, 'model-files.ts'))

    expect(seen.size).toBeGreaterThan(1)
    expect(specifiers.some((specifier) => specifier.startsWith('image-size'))).toBe(false)
    expect([...seen].some((file) => file.endsWith('describe-bytes.ts'))).toBe(false)
  })
})
