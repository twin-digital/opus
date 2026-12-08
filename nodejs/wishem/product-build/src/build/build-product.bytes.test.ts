// @vitest-environment node
import { mkdirSync, rmSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extract } from 'tar'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hashOf, RING, RING2, RING2_HASH, RING_HASH, writeAssetProduct } from '../run/asset-product.js'
import type { AssetProductOptions } from '../run/asset-product.js'
import { cleanupRuns, groupAlive, linkOf, runProduct, until } from '../run/run-process.js'
import type { RunningProduct } from '../run/run-process.js'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { ProductBuild } from './build-product.js'

// Measured: a build takes under 1 s. Limit: each test 15 s.
const BUILD_MS = 15_000

const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const STEP_ENTITY = 'e_7c2a1d3b-0e4f-4a69-b8c5-2d3e4f5a6b7c'
const H4 = 'sha256-0000000000000000000000000000000000000000000000000000000000000004'

// Limits of the test with run.mjs: each wait has its own, and the timeout is their sum plus 20 %.
const START_MS = 15_000
const REQUEST_MS = 5_000
const KILL_MS = 10_000
const CLONE_MS = 54_000

/**
 * A PNG of 1 by 1 pixel, which no other file of a test product holds.
 */
const DOT = new Uint8Array(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgZGIGAAAOAAfXb+R4AAAAAElFTkSuQmCC', 'base64'),
)
const DOT_HASH = hashOf(DOT)

/**
 * Writes `bytes/<name>` of a product folder for each entry.
 */
const writeBytesFolder = async (folder: string, files: Record<string, Uint8Array | string>) => {
  await mkdir(join(folder, 'bytes'), { recursive: true })
  for (const [name, data] of Object.entries(files)) {
    await writeFile(join(folder, 'bytes', name), data)
  }
}

/**
 * Waits for a promise, with its own limit.
 */
const within = async <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no ${label} within ${String(ms)} ms`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The address of the product, from the line of the link in the output of `run.mjs`.
 */
const addressOf = (started: RunningProduct) =>
  new Promise<string>((resolve, reject) => {
    started.child.stdout?.on('data', () => {
      const link = linkOf(started.output())
      if (link !== undefined) {
        resolve(new URL(link).origin.replace('ws:', 'http:'))
      }
    })
    started.child.once('close', () => {
      reject(new Error(`run.mjs ended with no address:\n${started.output()}`))
    })
  })

/**
 * Kills the process group of `run.mjs`, and waits until no process of it is left.
 */
const endRun = async (started: RunningProduct) => {
  await cleanupRuns()
  await until(
    () => !groupAlive(started),
    () => 'the process group stays',
    KILL_MS,
  )
}

const names = async (folder: string) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()

describe('buildProduct with bytes', () => {
  let root: string
  let count = 0

  /**
   * A product with an asset of `H1`, and an entity with a `bytes` value when `entityHash` is set.
   */
  const product = async (options: AssetProductOptions = {}) => {
    const folder = join(root, `product-${String(count++)}`)
    await writeAssetProduct(folder, options)
    return folder
  }

  /**
   * A product with an entity whose `image-list` value holds one item for each hash.
   */
  const listProduct = async (hashes: string[], options: AssetProductOptions = {}) => {
    const folder = await product(options)
    const definition = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
    await writeFile(join(folder, 'definitions', `${CT_STEP}.json`), JSON.stringify(definition))
    const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as { entities: unknown[] }
    const fields = { [FLD_IMAGES]: hashes.map((image) => ({ image, notes: {} })) }
    state.entities.push({
      id: STEP_ENTITY,
      enabled: true,
      components: [{ id: 'c_00000000-0000-4000-8000-0000000000c3', type: CT_STEP, enabled: true, fields }],
    })
    await writeFile(join(folder, 'state.json'), JSON.stringify(state, null, 2))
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

  it('holds bytes/<hash> of an item image that only the hidden store has', { timeout: BUILD_MS }, async () => {
    const built = await run(await listProduct([RING2_HASH]), 'item')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING2_HASH}`])
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING2_HASH)))).toEqual(RING2)
    expect((await names(built.folder)).some((file) => file.includes('.wishem'))).toBe(false)
    const entries = JSON.parse(await readFile(join(built.folder, 'bytes.json'), 'utf8')) as Record<string, unknown>
    expect(Object.keys(entries)).toContain(RING2_HASH)
  })

  it('warns for an item image with no bytes, builds, and holds no entry for it', { timeout: BUILD_MS }, async () => {
    const lines: string[] = []

    const built = await run(await listProduct([RING2_HASH, H4]), 'item-lost', (line) => lines.push(line))

    const warnings = lines.filter((line) => line.includes(H4))
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain(`Entity ${STEP_ENTITY} has the image "${H4}" at the index 1`)
    expect(warnings[0]).toContain('the field "images" of "Step"')
    const entries = JSON.parse(await readFile(join(built.folder, 'bytes.json'), 'utf8')) as Record<string, unknown>
    expect(Object.keys(entries)).toContain(RING2_HASH)
    expect(Object.keys(entries)).not.toContain(H4)
    expect(await bytesFiles(built)).toEqual([`bytes/${RING2_HASH}`])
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

  it('holds bytes/<hash> of a lost map with an empty hidden store', { timeout: BUILD_MS }, async () => {
    const folder = await product({ hidden: [] })
    await rm(join(folder, 'asset-files.json'))

    const built = await run(folder, 'lost-map-clone')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING_HASH}`])
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING_HASH)))).toEqual(RING)
  })

  it('holds bytes/<hash> of a renamed asset file with an empty hidden store', { timeout: BUILD_MS }, async () => {
    const folder = await product({ hidden: [] })
    await rename(join(folder, 'assets', 'ring.png'), join(folder, 'assets', 'renamed.png'))

    const built = await run(folder, 'renamed')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING_HASH}`])
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING_HASH)))).toEqual(RING)
  })

  it('holds bytes/<hash> of two hashes in one bytes folder', { timeout: BUILD_MS }, async () => {
    const folder = await product({ entityHash: RING2_HASH })
    await rm(join(folder, 'asset-files.json'))

    const built = await run(folder, 'two-hashes')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING_HASH}`, `bytes/${RING2_HASH}`].sort())
  })

  it('writes bytes.json as JSON with two spaces of indent and a final new line', { timeout: BUILD_MS }, async () => {
    const built = await run(await product({ entityHash: RING2_HASH }), 'json-format')
    const text = await readFile(join(built.folder, 'bytes.json'), 'utf8')

    expect(text).toBe(`${JSON.stringify(JSON.parse(text), null, 2)}\n`)
    expect(text.split('\n').length).toBeGreaterThan(3)
  })

  it('copies a .wishem and a bytes folder that are not at the top of the product', { timeout: BUILD_MS }, async () => {
    const folder = await product()
    for (const name of ['.wishem', 'bytes']) {
      await mkdir(join(folder, 'sub', name), { recursive: true })
      await writeFile(join(folder, 'sub', name, 'keep.txt'), 'x')
    }

    const built = await run(folder, 'nested-hidden')

    expect(await names(built.folder)).toContain('model/sub/.wishem/keep.txt')
    expect(await names(built.folder)).toContain('model/sub/bytes/keep.txt')
  })

  it('builds a clone from its byte files, and run.mjs serves them', { timeout: CLONE_MS }, async () => {
    const folder = await listProduct([DOT_HASH], { entityHash: RING2_HASH })
    await rm(join(folder, '.wishem'), { recursive: true })
    await writeBytesFolder(folder, {
      '.gitattributes': '* -text\n',
      [`${RING2_HASH}.png`]: RING2,
      [`${DOT_HASH}.png`]: DOT,
    })

    const built = await within(run(folder, 'clone'), BUILD_MS, 'build')

    expect(await bytesFiles(built)).toEqual([`bytes/${RING2_HASH}`, `bytes/${DOT_HASH}`].sort())
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING2_HASH)))).toEqual(RING2)
    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', DOT_HASH)))).toEqual(DOT)
    expect((await names(built.folder)).filter((file) => file.startsWith('model/bytes/'))).toEqual([])
    const entries = JSON.parse(await readFile(join(built.folder, 'bytes.json'), 'utf8')) as Record<string, unknown>
    expect(Object.keys(entries).sort()).toEqual([RING_HASH, RING2_HASH, DOT_HASH].sort())

    const started = runProduct(built.folder, ['--port', '0'])
    try {
      const address = await within(addressOf(started), START_MS, 'address line')
      const response = await fetch(`${address}/bytes/${DOT_HASH}`, { signal: AbortSignal.timeout(REQUEST_MS) })
      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(DOT)
    } finally {
      await within(endRun(started), KILL_MS, 'end of the process group')
    }
  })

  it('does not use a byte file with wrong bytes, and writes no build', { timeout: BUILD_MS }, async () => {
    const folder = await product({ entityHash: RING2_HASH, hidden: [] })
    await writeBytesFolder(folder, { [`${RING2_HASH}.png`]: DOT })

    const error = await run(folder, 'wrong-bytes').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('model')
    expect((error as BuildError).lines.join('\n')).toContain(RING2_HASH)
    expect(await outputs('wrong-bytes')).toEqual([])
  })

  it('takes the bytes of the hidden store when the byte file has wrong bytes', { timeout: BUILD_MS }, async () => {
    const folder = await product({ entityHash: RING2_HASH })
    await writeBytesFolder(folder, { [`${RING2_HASH}.png`]: DOT })

    const built = await run(folder, 'wrong-bytes-hidden')

    expect(new Uint8Array(await readFile(join(built.folder, 'bytes', RING2_HASH)))).toEqual(RING2)
  })

  it('logs the warning of a map of asset files that is not valid', { timeout: BUILD_MS }, async () => {
    const folder = await product()
    await writeFile(join(folder, 'asset-files.json'), '{}')
    const lines: string[] = []

    await run(folder, 'map-warning', (line) => lines.push(line))

    expect(lines.some((line) => line.includes('the map of the asset files is not valid, so it is ignored'))).toBe(true)
  })

  it('refuses an asset file with bytes that state.json does not name', { timeout: BUILD_MS }, async () => {
    const folder = await product({ file: RING2 })

    const error = await run(folder, 'edited').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('model')
    expect((error as BuildError).lines).toEqual([
      'wishem: problem in assets/ring.png: the asset file holds bytes that state.json does not name; start a construct for the product folder to send the edit',
      'wishem: the bytes of the model are not correct, so nothing was built',
    ])
    expect(await outputs('edited')).toEqual([])
  })

  it('refuses a missing asset file, and names the file', { timeout: BUILD_MS }, async () => {
    const folder = await product({ file: null })

    const error = await run(folder, 'restore').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).lines).toEqual([
      'wishem: problem in assets/ring.png: the asset file does not exist; start a construct for the product folder to write it',
      'wishem: the bytes of the model are not correct, so nothing was built',
    ])
    expect(await outputs('restore')).toEqual([])
  })

  it('empties an existing output folder with sub-folders when a later step fails', { timeout: BUILD_MS }, async () => {
    const views = join(root, 'views-for-failure')
    await mkdir(views, { recursive: true })
    const out = join(root, 'out-existing-empty')
    await mkdir(out)

    const error = await buildProduct({
      product: await product(),
      name: 'failing',
      stepMs: 50,
      out,
      godotViews: views,
      exportPack: () => Promise.reject(new Error('export failed')),
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('godot')
    expect(await readdir(out)).toEqual([])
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

  it('stops with the line of the hash when a file of the bytes cannot be read', { timeout: BUILD_MS }, async () => {
    const folder = await product({ entityHash: RING2_HASH })
    const asset = join(folder, 'assets', 'ring.png')
    const views = join(root, 'unreadable-views')
    await mkdir(views, { recursive: true })

    // The line of the pack comes before the copy of the model; the asset file is a folder in the copy.
    const error = await buildProduct({
      product: folder,
      name: 'unreadable',
      stepMs: 50,
      out: join(root, 'out-unreadable'),
      godotViews: views,
      exportPack: (options) => writeFile(options.outFile, 'pack'),
      log: (line) => {
        if (line.includes('Godot pack at')) {
          rmSync(asset)
          mkdirSync(asset)
        }
      },
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).lines).toContain(`wishem: the bytes of ${RING_HASH} cannot be read`)
    expect(await outputs('unreadable')).toEqual([])
  })
})
