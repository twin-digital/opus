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
  return { ...actual, readFile: vi.fn(actual.readFile) }
})

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const GIF = gif(2, 3)
const GIF_HASH = contentHash(GIF)
const BAD_HASH = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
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

  /** The files of the folder, as sorted relative paths. */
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

  it('gives two values with one hash the same file', async () => {
    await put('assets/ring.png', RING)
    await put('assets/ring-copy.png', RING)

    const result = await readModelBytes(
      folder,
      modelOf([
        [A1, RING_HASH],
        [A2, RING_HASH],
      ]),
    )

    expect([...result.files]).toEqual([['assets/ring-copy.png', RING_HASH]])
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

  it('uses the file of an entry of another value for a missing file of the map', async () => {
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
    expect(result.restores).toEqual([])
    expect(result.problems).toEqual([])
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
        message: `Entity ${E1} has the value "${RING_HASH}" in the component ${cid(E1, CT_IMG)} for the field "bytes" of "Image", and no asset file and no file of the hidden store holds bytes with that hash`,
        path: ['entities', 0, 'components', 0, 'fields', FLD_BYTES],
        source: 'state.json',
      },
      {
        severity: 'error',
        message: `Asset ${A1} has the value "${BAD_HASH}" in the component ${cid(A1, CT_IMG)} for the field "bytes" of "Image", and no asset file and no file of the hidden store holds bytes with that hash`,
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

  it('works for a model with no bytes value and no assets folder', async () => {
    const result = await readModelBytes(folder, modelOf([]))

    expect(result).toEqual({
      entries: {},
      files: new Map(),
      map: [],
      edits: [],
      restores: [],
      problems: [],
      warnings: [],
    })
  })
})
