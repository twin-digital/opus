// @vitest-environment node
import { rmSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extract } from 'tar'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hashOf, RING, RING2, RING2_HASH, RING_HASH, writeAssetProduct } from '../run/asset-product.js'
import type { AssetProductOptions } from '../run/asset-product.js'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { ProductBuild } from './build-product.js'

// Measured: a build takes under 1 s. Limit: each test 15 s.
const BUILD_MS = 15_000

const IMAGE_TYPE = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const IMAGE_FIELD = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const ENTITY = 'e_6b1f0c2a-9d3e-4f58-a7b4-1c2d3e4f5a6b'

const names = async (folder: string) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()

describe('buildProduct with bytes', () => {
  let root: string
  let count = 0

  /** A product with an asset of `H1`, and an entity with a `bytes` value when `entityHash` is set. */
  const product = async (options: AssetProductOptions & { entityHash?: string } = {}) => {
    const folder = join(root, `product-${String(count++)}`)
    await writeAssetProduct(folder, options)
    if (options.entityHash !== undefined) {
      const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as { entities: unknown[] }
      state.entities.push({
        id: ENTITY,
        enabled: true,
        components: [
          {
            id: 'c_00000000-0000-4000-8000-0000000000b2',
            type: IMAGE_TYPE,
            enabled: true,
            fields: { [IMAGE_FIELD]: options.entityHash },
          },
        ],
      })
      await writeFile(join(folder, 'state.json'), JSON.stringify(state, null, 2))
    }
    return folder
  }

  const run = (folder: string, name: string, log?: (line: string) => void) =>
    buildProduct({ product: folder, name, stepMs: 50, out: join(root, `out-${name}`), log })

  const bytesFiles = async (built: ProductBuild) => (await names(built.folder)).filter((f) => f.startsWith('bytes/'))

  const outputs = async (name: string) => (await readdir(root)).filter((file) => file.startsWith(`out-${name}`))

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-bytes-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('holds no bytes folder for a hash with an asset file', { timeout: BUILD_MS }, async () => {
    const built = await run(await product(), 'asset')

    expect(await bytesFiles(built)).toEqual([])
    expect(await names(built.folder)).toContain('model/assets/ring.png')
  })

  it('holds bytes/<hash> of an entity hash that only the hidden store has', { timeout: BUILD_MS }, async () => {
    const built = await run(await product({ entityHash: RING2_HASH }), 'entity')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING2_HASH}`])
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING2_HASH)))).toEqual(RING2)
    expect((await names(built.folder)).some((file) => file.includes('.wishem'))).toBe(false)
    const entries = JSON.parse(await readFile(join(built.folder, 'bytes.json'), 'utf8')) as Record<string, unknown>
    expect(Object.keys(entries).sort()).toEqual([RING_HASH, RING2_HASH].sort())
  })

  it('puts the same files in the archive, and no image-size in the bundles', { timeout: BUILD_MS }, async () => {
    const built = await run(await product({ entityHash: RING2_HASH }), 'archive')
    const unpacked = join(root, 'unpacked')
    await mkdir(unpacked)
    await extract({ file: built.archive, cwd: unpacked })

    expect(await names(join(unpacked, 'out-archive'))).toEqual(await names(built.folder))
    expect([...built.modules.run, ...built.modules.construct].filter((id) => id.includes('/image-size/'))).toEqual([])
    expect(await readFile(join(built.folder, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).not.toContain('image-size')
  })

  it('holds bytes/<hash> of an asset hash when the map is lost', { timeout: BUILD_MS }, async () => {
    const folder = await product()
    await rm(join(folder, 'asset-files.json'))

    const built = await run(folder, 'lost-map')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING_HASH}`])
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING_HASH)))).toEqual(RING)
  })

  it('refuses an entity hash with no bytes, and writes no build', { timeout: BUILD_MS }, async () => {
    const lost = hashOf(new Uint8Array([9, 9, 9]))

    const error = await run(await product({ entityHash: lost }), 'no-bytes').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).lines.join('\n')).toContain(lost)
    expect(await outputs('no-bytes')).toEqual([])
  })

  it('stops with the line of the hash when the bytes vanish before the write', { timeout: BUILD_MS }, async () => {
    const folder = await product({ entityHash: RING2_HASH })
    const blob = join(folder, '.wishem', 'blobs', RING2_HASH)

    // The line of the counts comes after the check of the bytes and before the first write.
    const error = await run(folder, 'vanish', (line) => {
      if (line.includes('component type')) {
        rmSync(blob)
      }
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('model')
    expect((error as BuildError).lines).toContain(`wishem: the bytes of ${RING2_HASH} cannot be read`)
    expect(await outputs('vanish')).toEqual([])
  })
})
