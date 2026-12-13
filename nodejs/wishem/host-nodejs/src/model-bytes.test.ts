import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Component, Model } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import { readModelBytes } from './model-bytes.js'
import { gif, RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, readdir: vi.fn(actual.readdir), readFile: vi.fn(actual.readFile) }
})

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const GIF = gif(2, 3)
const GIF_HASH = contentHash(GIF)
const A3 = 'a_7b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e'
const A4 = 'a_8c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
const BAD_HASH = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const stepType = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
const H4 = 'sha256-0000000000000000000000000000000000000000000000000000000000000004'
const items = (...hashes: string[]) => hashes.map((hash) => ({ image: hash, notes: {} }))
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const mapEntry = (assetId: string, assetPath: string) => ({
  path: assetPath,
  asset: assetId,
  component: cid(assetId, CT_IMG),
  field: FLD_BYTES,
})

describe('readModelBytes', () => {
  let folder: string
  const readFileSpy = vi.mocked(readFile)

  beforeEach(async () => {
    readFileSpy.mockClear()
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-model-bytes-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const put = async (name: string, data: Uint8Array | string) => {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true })
    await writeFile(path.join(folder, name), data)
  }
  const hidden = (data: Uint8Array, as = contentHash(data)) => put(`.wishem/blobs/${as}`, data)
  const writeMap = (entries: unknown[]) => put('asset-files.json', `${JSON.stringify({ files: entries }, null, 2)}\n`)

  const modelOf = (assets: [string, string][], entities: string[] = []): Model =>
    ({
      definitions: [imageType],
      entities: entities.map((hash, index) => ({
        id: index === 0 ? E1 : `e_00000000-0000-4000-8000-00000000000${index}`,
        enabled: true,
        components: [image(index === 0 ? E1 : `e_00000000-0000-4000-8000-00000000000${index}`, hash)],
      })),
      assets: assets.map(([id, hash]) => ({ id, enabled: true, components: [image(id, hash)] })),
    }) as unknown as Model

  /**
   * The files of the folder, as sorted relative paths.
   */
  const listing = async (): Promise<string[]> => {
    const out: string[] = []
    const walk = async (dir: string) => {
      for (const item of await readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name)
        if (item.isDirectory()) {
          await walk(full)
        } else {
          out.push(path.relative(folder, full))
        }
      }
    }
    await walk(folder)
    return out.sort()
  }

  const blobReads = () =>
    readFileSpy.mock.calls
      .map(([target]) => (typeof target === 'string' ? target : ''))
      .filter((target) => target.includes(`${path.sep}.wishem${path.sep}blobs${path.sep}`))
      .map((target) => path.basename(target))

  it('finds the file of a value by its hash', async () => {
    await put('assets/ring.png', RING)

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.files).toEqual(new Map([['assets/ring.png', RING_HASH]]))
    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
    expect(result.entries[RING_HASH]).toEqual({ mediaType: 'image/png', size: 75, width: 2, height: 2 })
    expect(result.problems).toEqual([])
    expect(result.edits).toEqual([])
    expect(result.restores).toEqual([])
  })

  it('gives each of two values with one hash its own file', async () => {
    await put('assets/a.png', RING)
    await put('assets/b.png', RING)

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING_HASH],
      ]),
    )

    expect([...result.files]).toEqual([
      ['assets/a.png', RING_HASH],
      ['assets/b.png', RING_HASH],
    ])
    expect(Object.keys(result.entries)).toEqual([RING_HASH])
    expect(result.problems).toEqual([])
  })

  it('reads the hidden store for a hash with no file, and for that hash only', async () => {
    await put('assets/other.png', RING2)
    await hidden(RING)
    await hidden(GIF)

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
    expect(result.files.size).toBe(0)
    expect(result.problems).toEqual([])
    expect(blobReads()).toEqual([RING_HASH])
  })

  it('does not read a file of the hidden store that no value names', async () => {
    await put('assets/ring.png', RING)
    await hidden(RING2)
    await hidden(GIF)

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(Object.keys(result.entries)).toEqual([RING_HASH])
    expect(blobReads()).toEqual([])
  })

  it('finds the file of a value through the map', async () => {
    await put('assets/ring.png', RING)
    await put('assets/stray.png', RING)
    await writeMap([mapEntry(A1, 'assets/stray.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect([...result.files]).toEqual([['assets/stray.png', RING_HASH]])
    expect(result.map).toEqual([mapEntry(A1, 'assets/stray.png')])
    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
    expect(result.edits).toEqual([])
    expect(result.problems).toEqual([])
  })

  it('reports a file of the map whose hash differs from the value as an edit', async () => {
    await put('assets/ring.png', RING2)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.edits).toEqual([{ path: 'assets/ring.png', hash: RING2_HASH }])
    expect([...result.files]).toEqual([['assets/ring.png', RING_HASH]])
    expect(result.entries).toEqual({})
    expect(result.problems).toEqual([])
  })

  it('reads the earlier bytes of an edit from the hidden store', async () => {
    await put('assets/ring.png', RING2)
    await hidden(RING)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.edits).toEqual([{ path: 'assets/ring.png', hash: RING2_HASH }])
    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
    expect(result.problems).toEqual([])
  })

  it('restores a missing file of the map from the hidden store', async () => {
    await hidden(RING)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.restores).toEqual([mapEntry(A1, 'assets/ring.png')])
    expect(result.files.size).toBe(0)
    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
    expect(result.problems).toEqual([])
  })

  it('uses another asset file with the hash for a missing file of the map', async () => {
    await put('assets/other.png', RING)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect([...result.files]).toEqual([['assets/other.png', RING_HASH]])
    expect(result.restores).toEqual([])
    expect(result.problems).toEqual([])
    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
  })

  it('restores a missing file of the map and claims no file of the entry of another value', async () => {
    await put('assets/ring-b.png', RING)
    await writeMap([mapEntry(A1, 'assets/ring-a.png'), mapEntry(A2, 'assets/ring-b.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING_HASH],
      ]),
    )

    expect([...result.files]).toEqual([['assets/ring-b.png', RING_HASH]])
    expect(result.restores).toEqual([mapEntry(A1, 'assets/ring-a.png')])
    expect(result.map.map((entry) => entry.path)).toEqual(['assets/ring-a.png', 'assets/ring-b.png'])
    expect(result.problems).toEqual([])
  })

  it('gives the path of an unnamed file of the hash for a missing file of the map', async () => {
    await put('assets/moved.png', RING)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.map).toEqual([mapEntry(A1, 'assets/moved.png')])
    expect(result.restores).toEqual([])
  })

  it('gives an unnamed file to the missing entry before a value with no entry', async () => {
    await put('assets/other.png', RING)
    await writeMap([mapEntry(A2, 'assets/ring.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING_HASH],
      ]),
    )

    expect(result.map).toEqual([mapEntry(A2, 'assets/other.png')])
    expect([...result.files]).toEqual([['assets/other.png', RING_HASH]])
    expect(result.restores).toEqual([])
  })

  it('gives the file that each value holds: its entry, a moved file, a file by hash, and a restore', async () => {
    await put('assets/kept.png', RING)
    await put('assets/moved.png', RING)
    await put('assets/found.png', RING)
    await hidden(RING)
    await writeMap([mapEntry(A1, 'assets/kept.png'), mapEntry(A2, 'assets/gone.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING_HASH],
        [A3, RING_HASH],
        [A4, RING_HASH],
      ]),
    )

    expect(result.held).toEqual([
      mapEntry(A1, 'assets/kept.png'),
      mapEntry(A2, 'assets/found.png'),
      mapEntry(A3, 'assets/moved.png'),
    ])
  })

  it('gives a restored value its path, and no path to the second entry of one path', async () => {
    await put('assets/ring.png', RING)
    await hidden(RING)
    await writeMap([mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring.png'), mapEntry(A3, 'assets/gone.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING_HASH],
        [A3, RING_HASH],
      ]),
    )

    expect(result.held).toEqual([mapEntry(A1, 'assets/ring.png'), mapEntry(A3, 'assets/gone.png')])
  })

  it('gives a problem for a missing file of the map whose bytes are nowhere', async () => {
    await writeMap([
      { path: 'assets/skip.png', asset: 'a_unknown', component: 'c_x', field: 'f_x' },
      mapEntry(A1, 'assets/ring.png'),
    ])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.problems).toEqual([
      {
        severity: 'error',
        message:
          `The asset file "assets/ring.png" of the asset ${A1}, the component ${cid(A1, CT_IMG)}, ` +
          `and the field "bytes" of "Image" does not exist, and no file of the hidden store holds bytes with the hash "${RING_HASH}"`,
        path: ['files', 1],
        source: 'asset-files.json',
      },
    ])
  })

  it('ignores a map that is not valid and searches by hash', async () => {
    await put('assets/ring.png', RING)
    await put('asset-files.json', '{"files": "no"}')

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.warnings).toEqual([
      {
        severity: 'warning',
        message: 'the map of the asset files is not valid, so it is ignored',
        path: [],
        source: 'asset-files.json',
      },
    ])
    expect(result.map).toEqual([])
    expect([...result.files]).toEqual([['assets/ring.png', RING_HASH]])
    expect(result.problems).toEqual([])
  })

  it('leaves out a map entry with a refused path, keeps the good entry, and gives one warning', async () => {
    await put('assets/ring.png', RING)
    await put('assets/ring2.png', RING2)
    await writeMap([mapEntry(A1, 'assets/a\\b.png'), mapEntry(A2, 'assets/ring2.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING2_HASH],
      ]),
    )

    expect(result.warnings).toEqual([
      {
        severity: 'warning',
        message: 'the path "assets/a\\b.png" is not a path "assets/<name>", so its entry is ignored',
        path: [],
        source: 'asset-files.json',
      },
    ])
    expect(result.map).toEqual([mapEntry(A2, 'assets/ring2.png')])
    expect([...result.files].sort()).toEqual([
      ['assets/ring.png', RING_HASH],
      ['assets/ring2.png', RING2_HASH],
    ])
  })

  it('ignores a map that is not JSON', async () => {
    await put('assets/ring.png', RING)
    await put('asset-files.json', 'not json')

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.warnings.map((warning) => warning.message)).toEqual([
      'the map of the asset files is not valid, so it is ignored',
    ])
    expect([...result.files]).toEqual([['assets/ring.png', RING_HASH]])
  })

  it('searches by hash for a value with no entry in the map', async () => {
    await put('assets/ring.png', RING)
    await put('assets/gif.gif', GIF)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, GIF_HASH],
      ]),
    )

    expect([...result.files].sort()).toEqual([
      ['assets/gif.gif', GIF_HASH],
      ['assets/ring.png', RING_HASH],
    ])
    expect(result.entries[GIF_HASH]).toEqual({ mediaType: 'image/gif', size: GIF.length, width: 2, height: 3 })
  })

  it('does not search a file that is the file of an entry, or that starts with a dot', async () => {
    await put('assets/ring.png', RING2)
    await put('assets/.hidden.png', RING)
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING2_HASH],
        [A2, RING_HASH],
      ]),
    )

    expect(result.files.has('assets/.hidden.png')).toBe(false)
    expect(result.problems.map((problem) => problem.path)).toEqual([
      ['assets', 1, 'components', 0, 'fields', FLD_BYTES],
    ])
  })

  it('warns when the bytes of the hidden store do not agree with their name', async () => {
    await hidden(RING2, RING_HASH)

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.warnings).toEqual([
      {
        severity: 'warning',
        message: 'the bytes do not agree with the hash, so they are ignored',
        path: [],
        source: `.wishem/blobs/${RING_HASH}`,
      },
    ])
    expect(result.entries).toEqual({})
    expect(result.problems).toHaveLength(1)
  })

  it('gives a problem for a hash with no bytes', async () => {
    const result = await readModelBytes(folder, modelOf([[A1, BAD_HASH]], [RING_HASH]))

    expect(result.problems).toEqual([
      {
        severity: 'error',
        message: `Entity ${E1} has the value "${RING_HASH}" in the component ${cid(E1, CT_IMG)} for the field "bytes" of "Image", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash`,
        path: ['entities', 0, 'components', 0, 'fields', FLD_BYTES],
        source: 'state.json',
      },
      {
        severity: 'error',
        message: `Asset ${A1} has the value "${BAD_HASH}" in the component ${cid(A1, CT_IMG)} for the field "bytes" of "Image", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash`,
        path: ['assets', 0, 'components', 0, 'fields', FLD_BYTES],
        source: 'state.json',
      },
    ])
  })

  it('reads the bytes of an entity value from the hidden store', async () => {
    await hidden(RING)

    const result = await readModelBytes(folder, modelOf([], [RING_HASH]))

    expect(result.entries).toEqual({ [RING_HASH]: describeBytes(RING) })
    expect(result.files.size).toBe(0)
    expect(result.problems).toEqual([])
  })

  it('gives no problem of state.json for a value whose file the map names and bytes are nowhere', async () => {
    await writeMap([mapEntry(A1, 'assets/ring.png')])

    const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

    expect(result.problems.map((problem) => problem.source)).toEqual(['asset-files.json'])
  })

  it('writes no file', async () => {
    await put('assets/ring.png', RING)
    await put('assets/stray.png', RING2)
    await hidden(GIF)
    await writeMap([mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/gone.png')])
    const before = await listing()
    const texts = await Promise.all(before.map((name) => readFile(path.join(folder, name))))

    await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, GIF_HASH],
      ]),
    )

    expect(await listing()).toEqual(before)
    const after = await Promise.all(before.map((name) => readFile(path.join(folder, name))))
    expect(after).toEqual(texts)
  })

  describe('the entries of the map name one value', () => {
    const CT_PAIR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const FLD_ONE = 'fld_3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f'
    const FLD_TWO = 'fld_4d5e6f7a-8b9c-4d0e-9f2a-3b4c5d6e7f80'
    const C1 = 'c_10000000-0000-4000-8000-000000000001'
    const C2 = 'c_10000000-0000-4000-8000-000000000002'
    const pairType = {
      id: CT_PAIR,
      label: 'Pair',
      fields: [
        { id: FLD_ONE, label: 'one', type: 'bytes' },
        { id: FLD_TWO, label: 'two', type: 'bytes' },
      ],
    }
    const pair = (id: string, fields: Record<string, string>) => ({ id, type: CT_PAIR, enabled: true, fields })
    const pairModel = (components: ReturnType<typeof pair>[]) =>
      ({ definitions: [pairType], entities: [], assets: [{ id: A1, enabled: true, components }] }) as unknown as Model
    const pairEntry = (component: string, field: string, assetPath: string) => ({
      path: assetPath,
      asset: A1,
      component,
      field,
    })

    it('gives an entry the component that it names', async () => {
      await put('assets/ring.png', RING)
      await put('assets/two.png', RING2)
      await writeMap([pairEntry(C2, FLD_ONE, 'assets/two.png')])

      const result = await readModelBytes(
        folder,
        pairModel([pair(C1, { [FLD_ONE]: RING_HASH }), pair(C2, { [FLD_ONE]: RING2_HASH })]),
      )

      expect(result.edits).toEqual([])
      expect(result.files.get('assets/two.png')).toBe(RING2_HASH)
    })

    it('gives an entry the field that it names', async () => {
      await put('assets/ring.png', RING)
      await put('assets/two.png', RING2)
      await writeMap([pairEntry(C1, FLD_TWO, 'assets/two.png')])

      const result = await readModelBytes(
        folder,
        pairModel([pair(C1, { [FLD_ONE]: RING_HASH, [FLD_TWO]: RING2_HASH })]),
      )

      expect(result.edits).toEqual([])
      expect(result.files.get('assets/two.png')).toBe(RING2_HASH)
    })

    it('names the place of each missing entry in the list of the file', async () => {
      await writeMap([pairEntry(C1, FLD_TWO, 'assets/same.png'), pairEntry(C1, FLD_ONE, 'assets/same.png')])

      const result = await readModelBytes(
        folder,
        pairModel([pair(C1, { [FLD_ONE]: RING_HASH, [FLD_TWO]: RING2_HASH })]),
      )

      expect(result.problems.map((problem) => problem.path)).toEqual([
        ['files', 0],
        ['files', 1],
      ])
    })

    it('uses a second entry for the same value as no entry', async () => {
      await put('assets/ring.png', RING)
      await put('assets/other.png', RING2)
      await writeMap([pairEntry(C1, FLD_ONE, 'assets/ring.png'), pairEntry(C1, FLD_ONE, 'assets/other.png')])

      const result = await readModelBytes(folder, pairModel([pair(C1, { [FLD_ONE]: RING_HASH })]))

      expect(result.edits).toEqual([])
      expect([...result.files]).toEqual([['assets/ring.png', RING_HASH]])
    })

    it('reports no edit for a file that two entries name when the first entry owns the file', async () => {
      await put('assets/x.png', RING)
      await writeMap([pairEntry(C1, FLD_ONE, 'assets/x.png'), pairEntry(C1, FLD_TWO, 'assets/x.png')])

      const result = await readModelBytes(
        folder,
        pairModel([pair(C1, { [FLD_ONE]: RING_HASH, [FLD_TWO]: RING2_HASH })]),
      )

      expect(result.edits).toEqual([])
    })
  })

  describe('an edited file is not the file of its old hash', () => {
    it('does not search the file of an entry for the hash of another value', async () => {
      await put('assets/a.png', RING)
      await writeMap([mapEntry(A1, 'assets/a.png')])

      const result = await readModelBytes(
        folder,
        modelOf([
          [A1, RING2_HASH],
          [A2, RING_HASH],
        ]),
      )

      expect(result.files.get('assets/a.png')).toBe(RING2_HASH)
      expect(result.problems.map((problem) => problem.path)).toEqual([
        ['assets', 1, 'components', 0, 'fields', FLD_BYTES],
      ])
    })

    it('reads the old hash of an edited file from the hidden store, not from the edited file', async () => {
      await put('assets/a.png', RING)
      await hidden(GIF)
      await writeMap([mapEntry(A1, 'assets/a.png')])

      const result = await readModelBytes(
        folder,
        modelOf([
          [A1, GIF_HASH],
          [A2, GIF_HASH],
        ]),
      )

      expect(result.entries[GIF_HASH]).toEqual(describeBytes(GIF))
    })

    it('does not claim another file with the old hash of an edited file', async () => {
      await put('assets/a.png', RING2)
      await put('assets/stray.png', RING)
      await writeMap([mapEntry(A1, 'assets/a.png')])

      const result = await readModelBytes(folder, modelOf([[A1, RING_HASH]]))

      expect([...result.files]).toEqual([['assets/a.png', RING_HASH]])
    })
  })

  it('describes the bytes of two files with one hash by the extension of the first file', async () => {
    const data = new TextEncoder().encode('hello')
    await put('assets/a.wav', data)
    await put('assets/b.ogg', data)
    await writeMap([mapEntry(A1, 'assets/a.wav'), mapEntry(A2, 'assets/b.ogg')])

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, contentHash(data)],
        [A2, contentHash(data)],
      ]),
    )

    expect(result.entries[contentHash(data)]).toEqual({ mediaType: 'audio/wav', size: 5 })
  })

  it('works for a model with no bytes value and no assets folder', async () => {
    const result = await readModelBytes(folder, modelOf([]))

    expect(result).toEqual({
      entries: {},
      files: new Map(),
      existing: new Set(),
      byteFiles: new Map(),
      map: [],
      held: [],
      edits: [],
      restores: [],
      problems: [],
      warnings: [],
    })
  })

  describe('the images of an image-list value', () => {
    const listModel = (entity: string[], asset: string[] = []): Model =>
      ({
        definitions: [stepType],
        entities: [{ id: E1, enabled: true, components: [comp(E1, CT_STEP, { [FLD_IMAGES]: items(...entity) })] }],
        assets: [{ id: A1, enabled: true, components: [comp(A1, CT_STEP, { [FLD_IMAGES]: items(...asset) })] }],
      }) as unknown as Model

    it('gives the entry of an item image that only the hidden store holds, and no asset file value', async () => {
      await hidden(RING2)

      const result = await readModelBytes(folder, listModel([RING2_HASH]))

      expect(result.entries).toEqual({ [RING2_HASH]: describeBytes(RING2) })
      expect(result.files.size).toBe(0)
      expect(result.map).toEqual([])
      expect(result.restores).toEqual([])
      expect(result.problems).toEqual([])
      expect(result.warnings).toEqual([])
    })

    it('gives one warning, no problem, and no entry for an item image with no bytes', async () => {
      await hidden(RING2)

      const result = await readModelBytes(folder, listModel([RING2_HASH, H4]))

      expect(result.problems).toEqual([])
      expect(Object.keys(result.entries)).toEqual([RING2_HASH])
      expect(result.warnings).toEqual([
        {
          severity: 'warning',
          message: `Entity ${E1} has the image "${H4}" at the index 1 in the component ${cid(E1, CT_STEP)} for the field "images" of "Step", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash`,
          path: ['entities', 0, 'components', 0, 'fields', FLD_IMAGES, 1, 'image'],
          source: path.resolve(folder, 'state.json'),
        },
      ])
    })

    it('gives one warning for each item with the same missing hash, in an entity and in an asset', async () => {
      const result = await readModelBytes(folder, listModel([H4, H4], [H4]))

      expect(result.problems).toEqual([])
      expect(result.warnings.map((warning) => warning.path)).toEqual([
        ['entities', 0, 'components', 0, 'fields', FLD_IMAGES, 0, 'image'],
        ['entities', 0, 'components', 0, 'fields', FLD_IMAGES, 1, 'image'],
        ['assets', 0, 'components', 0, 'fields', FLD_IMAGES, 0, 'image'],
      ])
    })

    it('names the asset in the warning for an item image of an asset', async () => {
      const result = await readModelBytes(folder, listModel([], [H4]))

      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0].message).toContain(`Asset ${A1} has the image "${H4}" at the index 0`)
      expect(result.warnings[0].path).toEqual(['assets', 0, 'components', 0, 'fields', FLD_IMAGES, 0, 'image'])
    })

    it('writes no asset file and no entry of the map for an item image of an asset', async () => {
      await hidden(RING2)

      const result = await readModelBytes(folder, listModel([], [RING2_HASH]))

      expect(result.entries).toEqual({ [RING2_HASH]: describeBytes(RING2) })
      expect(result.files.size).toBe(0)
      expect(result.map).toEqual([])
      expect(result.edits).toEqual([])
      expect(result.restores).toEqual([])
      expect(await listing()).toEqual([`.wishem/blobs/${RING2_HASH}`])
    })

    it('gives no file for an unmapped asset file with the bytes of an item image', async () => {
      await hidden(RING2)
      await put('assets/x.png', RING2)

      const result = await readModelBytes(folder, listModel([], [RING2_HASH]))

      expect(result.files.size).toBe(0)
      expect(result.entries).toEqual({ [RING2_HASH]: describeBytes(RING2, { extension: undefined }) })
    })
  })

  describe('the byte files', () => {
    const listModel = (entity: string[], bytesValue?: string): Model =>
      ({
        definitions: [imageType, stepType],
        entities: [
          {
            id: E1,
            enabled: true,
            components: [
              comp(E1, CT_STEP, { [FLD_IMAGES]: items(...entity) }),
              ...(bytesValue === undefined ? [] : [image(E1, bytesValue)]),
            ],
          },
        ],
        assets: [],
      }) as unknown as Model

    it('reads the byte file of an item image and of an entity value, with no hidden store', async () => {
      await put(`bytes/${RING2_HASH}.png`, RING2)
      await put(`bytes/${RING_HASH}.png`, RING)

      const result = await readModelBytes(folder, listModel([RING2_HASH], RING_HASH))

      expect(result.entries).toEqual({ [RING2_HASH]: describeBytes(RING2), [RING_HASH]: describeBytes(RING) })
      expect(result.byteFiles).toEqual(
        new Map([
          [`bytes/${RING2_HASH}.png`, RING2_HASH],
          [`bytes/${RING_HASH}.png`, RING_HASH],
        ]),
      )
      expect(result.problems).toEqual([])
      expect(result.warnings).toEqual([])
      expect(result.files.size).toBe(0)
    })

    it('reads a byte file before the hidden store, and writes no file', async () => {
      await put(`bytes/${RING2_HASH}.png`, RING2)
      await hidden(RING2)
      const before = await listing()

      const result = await readModelBytes(folder, listModel([RING2_HASH]))

      expect(blobReads()).toEqual([])
      expect(result.byteFiles).toEqual(new Map([[`bytes/${RING2_HASH}.png`, RING2_HASH]]))
      expect(await listing()).toEqual(before)
    })

    it('takes the media type of the bytes, and the extension of the byte file', async () => {
      const data = new Uint8Array([1, 2, 3, 4, 5])
      await put(`bytes/${contentHash(data)}.wav`, data)

      const result = await readModelBytes(folder, listModel([contentHash(data)]))

      expect(result.entries[contentHash(data)]).toEqual(describeBytes(data, { extension: '.wav' }))
    })

    it('warns for a byte file with wrong bytes, and goes on to the hidden store', async () => {
      await put(`bytes/${RING2_HASH}.png`, RING)
      await hidden(RING2)

      const result = await readModelBytes(folder, listModel([], RING2_HASH))

      expect(result.warnings).toEqual([
        {
          severity: 'warning',
          message: 'the bytes do not agree with the hash, so they are ignored',
          path: [],
          source: `bytes/${RING2_HASH}.png`,
        },
      ])
      expect(result.entries).toEqual({ [RING2_HASH]: describeBytes(RING2) })
      expect(result.byteFiles.size).toBe(0)
      expect(result.problems).toEqual([])
    })

    it('takes the next file of the hash when the first has wrong bytes', async () => {
      await put(`bytes/${RING2_HASH}.bin`, RING)
      await put(`bytes/${RING2_HASH}.png`, RING2)

      const result = await readModelBytes(folder, listModel([RING2_HASH]))

      expect(result.byteFiles).toEqual(new Map([[`bytes/${RING2_HASH}.png`, RING2_HASH]]))
      expect(result.warnings.map((warning) => warning.source)).toEqual([`bytes/${RING2_HASH}.bin`])
    })

    it('lists bytes/ one time for two needed hashes', async () => {
      await put(`bytes/${RING2_HASH}.png`, RING2)
      await put(`bytes/${RING_HASH}.png`, RING)
      vi.mocked(readdir).mockClear()

      await readModelBytes(folder, listModel([RING2_HASH], RING_HASH))

      const listings = vi.mocked(readdir).mock.calls.filter(([target]) => target === path.join(folder, 'bytes'))
      expect(listings).toHaveLength(1)
    })

    it('does not read a byte file for a hash that no value needs, or that an asset file holds', async () => {
      await put(`bytes/${RING_HASH}.png`, RING)
      await put(`bytes/${RING2_HASH}.png`, RING2)
      await put('assets/ring.png', RING)
      await put(`.wishem/blobs/${RING2_HASH}`, RING2)
      // `RING_HASH` is needed and has an asset file. `RING2_HASH` is a value of an asset only.
      const model = {
        definitions: [imageType, stepType],
        entities: [{ id: E1, enabled: true, components: [comp(E1, CT_STEP, { [FLD_IMAGES]: items(RING_HASH) })] }],
        assets: [
          { id: A1, enabled: true, components: [image(A1, RING_HASH)] },
          { id: A2, enabled: true, components: [image(A2, RING2_HASH)] },
        ],
      } as unknown as Model

      const result = await readModelBytes(folder, model)

      const byteReads = readFileSpy.mock.calls.filter(([file]) =>
        (file as string).startsWith(path.join(folder, 'bytes')),
      )
      expect(byteReads).toEqual([])
      expect(result.byteFiles.size).toBe(0)
      expect(result.files).toEqual(new Map([['assets/ring.png', RING_HASH]]))
    })

    it('gives the problem of an entity value with no byte file and no other bytes', async () => {
      const result = await readModelBytes(folder, listModel([], RING_HASH))

      expect(result.problems).toHaveLength(1)
      expect(result.problems[0].message).toContain(
        `and no asset file, no byte file, and no file of the hidden store holds bytes with that hash`,
      )
    })

    it('gives the warning of an item image with no bytes', async () => {
      const result = await readModelBytes(folder, listModel([H4]))

      expect(result.problems).toEqual([])
      expect(result.warnings[0].message).toContain(
        `and no asset file, no byte file, and no file of the hidden store holds bytes with that hash`,
      )
    })
  })
})
