import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { byteIndexInputs, createByteIndex, createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Component, Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModelBytes } from './model-bytes.js'
import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { gif, RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'
import { readFolderSync } from './test/model-folder.js'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, rename: vi.fn(actual.rename), rm: vi.fn(actual.rm), writeFile: vi.fn(actual.writeFile) }
})

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const actualRead = (await vi.importActual<typeof import('./read-model-folder.js')>('./read-model-folder.js'))
  .readModelFolder
const actualFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const CT_LBL = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD_TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const CT_FLICKER = 'ct_5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const E2 = 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const PATH1 = 'assets/image-5f0e1d2c.png'
const GIF = gif(2, 3)
const GIF_HASH = contentHash(GIF)

const rootCannotLock = process.getuid?.() === 0

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const labelType = (withTitle = true) => ({
  id: CT_LBL,
  label: 'Label',
  fields: withTitle ? [{ id: FLD_TITLE, label: 'title', type: 'string' }] : [],
})
const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const stepType = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const label = (title: string): Component[] => [comp(E1, CT_LBL, { [FLD_TITLE]: title })]
const asset = (id: string, hash: string) => ({ id, enabled: true, components: [image(id, hash)] })
const mapEntry = (id: string, assetPath = PATH1) => ({
  path: assetPath,
  asset: id,
  component: cid(id, CT_IMG),
  field: FLD_BYTES,
})

const entryOf = (data: Uint8Array) => describeBytes(data)

describe('the storage subsystem and the asset files', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  const inputs = storeInputs()
  const bytesInputs = byteIndexInputs('bytes')
  const locked: string[] = []
  const writes: AssetWrite[] = []
  let waiters: ((write: AssetWrite) => void)[] = []
  const order: string[] = []
  const folders: { step: string; ok: boolean }[] = []

  const store = () => hub.read().store as Model
  const part = () => hub.read().bytes as ByteIndexPart
  const filesInputs = () => hub.record().filter((input) => input.source === 'files')
  const assetPath = (name: string) => path.join(folder, name)
  const assetNames = () => readdir(assetPath('assets')).then((names) => names.sort())
  const exists = (name: string) =>
    stat(assetPath(name)).then(
      () => true,
      () => false,
    )
  const text = (name: string) => readFile(assetPath(name), 'utf8')
  const bytes = async (name: string) => new Uint8Array(await readFile(assetPath(name)))
  const mapOnDisk = async () => JSON.parse(await text('asset-files.json')) as { files: unknown[] }
  const stateOnDisk = async () =>
    JSON.parse(await text('state.json')) as { entities: unknown[]; assets?: { id: string }[] }

  /**
   * Resolves with the next end of the write job of the asset files.
   */
  const nextWrite = () =>
    new Promise<AssetWrite>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters = waiters.filter((waiter) => waiter !== done)
        reject(new Error('no end of a write job'))
      }, 4000)
      const done = (write: AssetWrite) => {
        clearTimeout(timer)
        resolve(write)
      }
      waiters.push(done)
    })

  /**
   * Submits an input, and waits for the end of its write job.
   */
  const send = async (input: Parameters<Port['submit']>[0]) => {
    const done = nextWrite()
    const result = await client.submit(input)
    expect(result.ok).toBe(true)
    return done
  }

  const addBytes = async (data: Uint8Array) => send(bytesInputs.add({ hash: contentHash(data), ...entryOf(data) }))

  const setImage = (owner: string, hash: string) =>
    inputs.setField({ component: cid(owner, CT_IMG), field: FLD_BYTES, value: hash })

  /**
   * Called after each commit of a model file, with the target and whether a file was placed.
   */
  let afterCommit: ((target: string, written: boolean) => void) | undefined

  /**
   * Called before each commit of a file, with the paths.
   */
  let holdHook: ((paths: readonly string[]) => Promise<void>) | undefined

  const note = async (step: string) => {
    const result = validateModel((await actualRead(folder)).data)
    order.push(step)
    folders.push({ step, ok: result.ok })
  }

  /**
   * Records each rename and removal of a file of the model folder, and a read of the folder after each.
   */
  const recordOrder = (after?: (step: string) => Promise<void>) => {
    afterCommit = (target, written) => {
      const step = path.relative(folder, target)
      const result = readFolderSync(folder)
      order.push(written ? step : `rm ${step}`)
      folders.push({ step, ok: result.ok })
    }
    vi.mocked(rename).mockImplementation(async (from, to) => {
      await actualFs.rename(from, to)
      const step = path.relative(folder, String(to))
      if (!step.startsWith('.wishem')) {
        await note(step)
        await after?.(step)
      }
    })
    vi.mocked(rm).mockImplementation(async (target, options) => {
      await actualFs.rm(target, options)
      const step = path.relative(folder, String(target))
      if (!step.startsWith('.wishem') && !step.endsWith('.tmp')) {
        await note(`rm ${step}`)
      }
    })
  }

  interface StartOptions {
    /**
     * The model has the asset `A1` with `RING` and its asset file.
     */
    withAsset?: boolean
    /**
     * The hidden store holds the bytes. Default `true`.
     */
    hidden?: boolean
    byteIndex?: boolean
    watch?: boolean
    /**
     * The model has the component type with an `image-list` field.
     */
    withList?: boolean
  }

  const start = async ({
    withAsset = false,
    hidden = true,
    byteIndex = true,
    watch = false,
    withList = false,
  }: StartOptions = {}) => {
    const definitions = [imageType, labelType(), ...(withList ? [stepType] : [])]
    await mkdir(assetPath('definitions'), { recursive: true })
    for (const definition of definitions) {
      await writeFile(assetPath(`definitions/${definition.id}.json`), JSON.stringify(definition))
    }
    const model = {
      definitions,
      entities: [{ id: E1, enabled: true, components: label('Hi') }],
      assets: withAsset ? [asset(A1, RING_HASH)] : [],
    } as unknown as Model
    await writeFile(
      assetPath('state.json'),
      JSON.stringify(withAsset ? { entities: model.entities, assets: model.assets } : { entities: model.entities }),
    )
    if (hidden) {
      const hiddenStore = createByteStore({ folder })
      await hiddenStore.write(RING)
      await hiddenStore.write(RING2)
      await hiddenStore.write(GIF)
    }
    if (withAsset) {
      await mkdir(assetPath('assets'))
      await writeFile(assetPath(PATH1), RING)
      await writeFile(assetPath('asset-files.json'), `${JSON.stringify({ files: [mapEntry(A1)] }, null, 2)}\n`)
    }
    const entries: ByteIndexPart = withAsset ? { [RING_HASH]: entryOf(RING) } : {}
    const firstBytes: ModelBytes = {
      entries,
      files: new Map(withAsset ? [[PATH1, RING_HASH]] : []),
      existing: new Set(),
      byteFiles: new Map(),
      map: withAsset ? [mapEntry(A1)] : [],
      edits: [],
      held: withAsset ? [mapEntry(A1)] : [],
      restores: [],
      problems: [],
      warnings: [],
    }
    const checked = validateModel(model)
    if (!checked.ok) {
      throw new Error('the fixture is not correct')
    }
    hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries }),
        createStore({ model: checked.model, ...(byteIndex ? { byteIndex: 'bytes' } : {}) }),
      ],
    })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: checked.model,
      log: (line) => lines.push(line),
      onCommitStep: (step, target) => {
        if (step === 'placed') {
          afterCommit?.(target, existsSync(target))
        }
      },
      holdWrite: (paths) => holdHook?.(paths) ?? Promise.resolve(),
      ...(byteIndex ? { byteIndex: 'bytes', firstBytes } : {}),
      onAssetWrite: (write) => {
        writes.push(write)
        waiters.splice(0).forEach((waiter) => {
          waiter(write)
        })
      },
    })
    hub.start()
    client = hub.attach({ id: 'client', kind: 'input' })
    if (watch) {
      const settled = nextWrite()
      storage.watch()
      await settled
    }
  }

  beforeEach(async () => {
    lines = []
    writes.length = 0
    waiters = []
    order.length = 0
    folders.length = 0
    afterCommit = undefined
    holdHook = undefined
    vi.mocked(rename).mockReset()
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(rm).mockReset()
    vi.mocked(rm).mockImplementation(actualFs.rm)
    vi.mocked(readModelFolder).mockReset()
    vi.mocked(readModelFolder).mockImplementation(actualRead)
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-assets-'))
  })

  afterEach(async () => {
    await storage.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    await Promise.all(locked.splice(0).map((target) => chmod(target, 0o755)))
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(rm).mockImplementation(actualFs.rm)
    await actualFs.rm(folder, { recursive: true, force: true })
  })

  describe('Each bytes value of an asset has an asset file', () => {
    it('writes the asset file, the map, and state.json for an added asset', async () => {
      await start()
      await addBytes(RING)
      recordOrder()
      const end = await send(inputs.addAsset(asset(A1, RING_HASH)))
      expect(end).toEqual({ written: [PATH1], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await bytes(PATH1)).toEqual(RING)
      expect(await mapOnDisk()).toEqual({ files: [mapEntry(A1)] })
      expect(await text('asset-files.json')).not.toContain('sha256')
      expect((await stateOnDisk()).assets?.map((item) => item.id)).toEqual([A1])
      expect(order).toEqual([PATH1, 'asset-files.json', 'state.json'])
    })

    it('copies the picture of asset A to asset B', async () => {
      await start()
      await storage.bytes?.put(RING, { name: 'shield-block' })
      await storage.bytes?.put(RING2, { name: 'shield-block' })
      await send(inputs.addAsset(asset(A1, RING_HASH)))
      await send(inputs.addAsset(asset(A2, RING2_HASH)))
      const pathB = storage.bytes?.fileOf(A2, cid(A2, CT_IMG), FLD_BYTES)
      expect(storage.bytes?.fileOf(A1, cid(A1, CT_IMG), FLD_BYTES)).toBe('assets/shield-block.png')
      expect(pathB).toMatch(/^assets\/shield-block-\d+\.png$/)
      const before = await assetNames()
      expect(await bytes(pathB ?? '')).toEqual(RING2)
      await send(setImage(A2, RING_HASH))
      expect(await bytes(pathB ?? '')).toEqual(RING)
      expect(await bytes('assets/shield-block.png')).toEqual(RING)
      expect(await assetNames()).toEqual(before)
      const map = (await mapOnDisk()).files
      expect(map).toContainEqual(mapEntry(A2, pathB))
    })

    it('two imports with equal bytes give two files', async () => {
      await start()
      await storage.bytes?.put(RING, { name: 'Iron Ring' })
      await send(inputs.addAsset(asset(A1, RING_HASH)))
      await send(inputs.addAsset(asset(A2, RING_HASH)))
      expect(await assetNames()).toEqual(['iron-ring-2.png', 'iron-ring.png'])
      expect(await bytes('assets/iron-ring.png')).toEqual(RING)
      expect(await bytes('assets/iron-ring-2.png')).toEqual(RING)
      expect(await mapOnDisk()).toEqual({
        files: [mapEntry(A1, 'assets/iron-ring.png'), mapEntry(A2, 'assets/iron-ring-2.png')],
      })
    })

    it('removes only the file of the removed asset of two assets with equal bytes', async () => {
      await start()
      await storage.bytes?.put(RING, { name: 'Iron Ring' })
      await send(inputs.addAsset(asset(A1, RING_HASH)))
      await send(inputs.addAsset(asset(A2, RING_HASH)))
      const end = await send(inputs.removeAsset(A2))
      expect(end.removed).toEqual(['assets/iron-ring-2.png'])
      expect(await assetNames()).toEqual(['iron-ring.png'])
      expect(await bytes('assets/iron-ring.png')).toEqual(RING)
    })

    it('writes no asset file for a bytes value of an entity', async () => {
      await start({ withAsset: true })
      recordOrder()
      const entity = { id: E2, enabled: true, components: [image(E2, RING_HASH)] }
      const end = await send(inputs.addEntity(entity))
      expect(end).toEqual({
        written: [],
        removed: [],
        bytesWritten: [`bytes/${RING_HASH}.png`],
        bytesRemoved: [],
        held: false,
      })
      expect(await assetNames()).toEqual(['image-5f0e1d2c.png'])
      expect(order).toEqual(['bytes/.gitattributes', `bytes/${RING_HASH}.png`, 'state.json'])
    })

    it('writes no asset file and no map entry for an image-list value of an asset', async () => {
      await start({ withList: true })
      await addBytes(RING)
      const list = [{ image: RING_HASH, notes: {} }]
      const step = comp(A1, CT_STEP, { [FLD_IMAGES]: list })
      const end = await send(inputs.addAsset({ id: A1, enabled: true, components: [step] }))
      expect(end).toEqual({
        written: [],
        removed: [],
        bytesWritten: [`bytes/${RING_HASH}.png`],
        bytesRemoved: [],
        held: false,
      })
      expect(existsSync(assetPath('assets'))).toBe(false)
      expect(existsSync(assetPath('asset-files.json'))).toBe(false)
      expect(await bytes(`.wishem/blobs/${RING_HASH}`)).toEqual(RING)
      expect((await stateOnDisk()).assets?.map((item) => item.id)).toEqual([A1])
    })

    it('keeps no bytes in a storage subsystem with no byte index', async () => {
      await start({ byteIndex: false, hidden: false })
      const written = new Promise<void>((resolve) => {
        afterCommit = (target) => {
          if (target.endsWith('state.json')) {
            resolve()
          }
        }
      })
      expect((await client.submit(inputs.addAsset(asset(A1, RING_HASH)))).ok).toBe(true)
      await written
      await storage.close()
      expect((await stateOnDisk()).assets?.map((item) => item.id)).toEqual([A1])
      expect(await readdir(folder).then((names) => names.sort())).toEqual(['definitions', 'state.json'])
      expect(writes).toEqual([])
    })

    it('writes no assets, no map, and no hidden store for a model with no bytes value', async () => {
      await start({ hidden: false })
      const end = await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Changed' }))
      expect(end).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await readdir(folder).then((names) => names.sort())).toEqual(['definitions', 'state.json'])
    })
  })

  describe('A change of a value writes its asset file', () => {
    it('keeps the name for a new version, and writes the map only when it differs', async () => {
      await start({ withAsset: true })
      await addBytes(RING2)
      const before = await text('asset-files.json')
      recordOrder()
      const end = await send(setImage(A1, RING2_HASH))
      expect(end).toEqual({ written: [PATH1], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await bytes(PATH1)).toEqual(RING2)
      expect(await text('asset-files.json')).toBe(before)
      expect(order).toEqual([PATH1, 'state.json'])
    })

    it('writes the new file and not the old file for a new version of a GIF', async () => {
      await start({ withAsset: true })
      await addBytes(GIF)
      const end = await send(setImage(A1, GIF_HASH))
      expect(end).toEqual({
        written: ['assets/image-5f0e1d2c.gif'],
        removed: [PATH1],
        bytesWritten: [],
        bytesRemoved: [],
        held: false,
      })
      expect(await assetNames()).toEqual(['image-5f0e1d2c.gif'])
      expect(await bytes('assets/image-5f0e1d2c.gif')).toEqual(GIF)
      expect(await mapOnDisk()).toEqual({ files: [mapEntry(A1, 'assets/image-5f0e1d2c.gif')] })
    })

    it('writes the bytes of H1 for a rewind from H2 to H1', async () => {
      await start({ withAsset: true })
      await addBytes(RING2)
      const before = hub.record().at(-1)?.seq ?? 0
      await send(setImage(A1, RING2_HASH))
      expect(await bytes(PATH1)).toEqual(RING2)
      const end = await send(hubInputs.rewind(before))
      expect(end).toEqual({ written: [PATH1], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await bytes(PATH1)).toEqual(RING)
      expect((await stateOnDisk()).assets).toEqual(store().assets)
      expect(Object.keys(part()).sort()).toEqual([RING_HASH, RING2_HASH].sort())
    })

    it('removes the file of a removed asset, keeps its bytes, and gives the same name after a rewind', async () => {
      await start({ withAsset: true })
      const before = hub.record().at(-1)?.seq ?? 0
      recordOrder()
      const removal = await send(inputs.removeAsset(A1))
      expect(removal).toEqual({ written: [], removed: [PATH1], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await exists(PATH1)).toBe(false)
      expect(await exists(`.wishem/blobs/${RING_HASH}`)).toBe(true)
      expect(await mapOnDisk()).toEqual({ files: [] })
      expect(order).toEqual(['asset-files.json', 'state.json', `rm ${PATH1}`])
      expect(folders.every((item) => item.ok)).toBe(true)

      const restored = await send(hubInputs.rewind(before))
      expect(restored).toEqual({ written: [PATH1], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await bytes(PATH1)).toEqual(RING)
      expect(await mapOnDisk()).toEqual({ files: [mapEntry(A1)] })
    })

    it('writes again a missing asset file of a value when the store does not change', async () => {
      await start({ withAsset: true })
      await addBytes(RING2)
      await rm(assetPath(PATH1))
      const end = await addBytes(GIF)
      expect(end).toEqual({ written: [PATH1], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await bytes(PATH1)).toEqual(RING)
    })

    it('prints a line for a hash with no bytes in the hidden store and writes state.json', async () => {
      await start({ withAsset: true, hidden: false })
      await addBytes(GIF)
      const end = await send(setImage(A1, GIF_HASH))
      expect(end).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(lines).toContain(
        `wishem: the hidden store has no bytes for ${GIF_HASH}, so assets/image-5f0e1d2c.gif is not written`,
      )
      expect(await bytes(PATH1)).toEqual(RING)
      expect(JSON.stringify((await stateOnDisk()).assets)).toContain(GIF_HASH)
    })
  })

  describe('The write order of the asset files', () => {
    it('writes a new definition, the asset file, and then state.json, and each folder is correct', async () => {
      await start({ withAsset: true })
      await addBytes(RING2)
      recordOrder()
      const flicker = { id: CT_FLICKER, label: 'Flicker', fields: [] }
      const model = {
        definitions: [...store().definitions, flicker],
        entities: [...store().entities, { id: E2, enabled: true, components: [comp(E2, CT_FLICKER)] }],
        assets: [asset(A1, RING2_HASH)],
      }
      const end = await send(inputs.replaceModel(model))
      expect(end).toEqual({ written: [PATH1], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(order).toEqual([`definitions/${CT_FLICKER}.json`, PATH1, 'state.json'])
      expect(folders.map((item) => item.ok)).toEqual([true, true, true])
    })

    it('writes a definition that removes a field after state.json, and removes the asset file last', async () => {
      await start({ withAsset: true })
      recordOrder()
      const model = {
        definitions: [imageType, labelType(false)],
        entities: [{ id: E1, enabled: true, components: [comp(E1, CT_LBL, {})] }],
        assets: [],
      } as unknown as Model
      const end = await send(inputs.replaceModel(model))
      expect(end).toEqual({ written: [], removed: [PATH1], bytesWritten: [], bytesRemoved: [], held: false })
      expect(order).toEqual(['asset-files.json', 'state.json', `definitions/${CT_LBL}.json`, `rm ${PATH1}`])
      expect(folders.every((item) => item.ok)).toBe(true)
    })

    it('sends no input for a read of the folder between two steps of a job', async () => {
      await start({ watch: true })
      await addBytes(RING)
      let read: Promise<void> | undefined
      let resolveRead: () => void = () => undefined
      vi.mocked(readModelFolder).mockImplementation(async (target) => {
        const result = await actualRead(target)
        resolveRead()
        return result
      })
      recordOrder()
      holdHook = async (paths) => {
        if (paths.some((item) => item.startsWith('assets/')) && read === undefined) {
          read = new Promise<void>((resolve) => {
            resolveRead = resolve
          })
          await actualFs.writeFile(assetPath('notes.txt.part'), 'x')
          await actualFs.rename(assetPath('notes.txt.part'), assetPath('notes.txt'))
          await read
        }
      }
      const flicker = { id: CT_FLICKER, label: 'Flicker', fields: [] }
      const model = {
        definitions: [...store().definitions, flicker],
        entities: store().entities,
        assets: [asset(A1, RING_HASH)],
      }
      const end = await send(inputs.replaceModel(model))
      expect(end.written).toEqual([PATH1])
      await storage.close()
      expect(read).toBeDefined()
      expect(filesInputs()).toEqual([])
      expect(folders.every((item) => item.ok)).toBe(true)
    })

    it('sends no input for a read of the folder between the asset file and state.json', async () => {
      await start({ watch: true })
      await addBytes(RING)
      let read: Promise<void> | undefined
      let resolveRead: () => void = () => undefined
      vi.mocked(readModelFolder).mockImplementation(async (target) => {
        const result = await actualRead(target)
        resolveRead()
        return result
      })
      recordOrder()
      holdHook = async (paths) => {
        if (paths.includes('state.json') && read === undefined) {
          read = new Promise<void>((resolve) => {
            resolveRead = resolve
          })
          await actualFs.writeFile(assetPath('notes.txt.part'), 'x')
          await actualFs.rename(assetPath('notes.txt.part'), assetPath('notes.txt'))
          await read
        }
      }
      const flicker = { id: CT_FLICKER, label: 'Flicker', fields: [] }
      const model = {
        definitions: [...store().definitions, flicker],
        entities: store().entities,
        assets: [asset(A1, RING_HASH)],
      }
      const end = await send(inputs.replaceModel(model))
      expect(end.written).toEqual([PATH1])
      await storage.close()
      expect(read).toBeDefined()
      expect(order.indexOf(PATH1)).toBeLessThan(order.indexOf('state.json'))
      expect(filesInputs()).toEqual([])
      expect(folders.every((item) => item.ok)).toBe(true)
    })
  })
  describe('A failed write of a definition file holds the asset files', () => {
    it.skipIf(rootCannotLock)(
      'writes no asset file and no state.json while a definition cannot be written',
      async () => {
        await start({ withAsset: true })
        await addBytes(RING2)
        const stateBefore = await text('state.json')
        await chmod(assetPath('definitions'), 0o555)
        locked.push(assetPath('definitions'))

        const renamed = { ...labelType(), label: 'Caption' }
        const model = { ...store(), definitions: [imageType, renamed] } as unknown as Model
        const first = await send(inputs.replaceModel(model))
        expect(first).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: true })

        const second = await send(setImage(A1, RING2_HASH))
        expect(second).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: true })
        expect(await bytes(PATH1)).toEqual(RING)
        expect(await text('state.json')).toBe(stateBefore)
        expect(lines.filter((line) => line.includes('state.json is not written'))).toHaveLength(1)
      },
    )
  })

  describe('A failed write of an asset file holds state.json', () => {
    it('writes no state.json and keeps the old file when an asset file cannot be written', async () => {
      await start({ withAsset: true })
      await addBytes(RING2)
      const stateBefore = await text('state.json')
      holdHook = (paths) =>
        paths.some((item) => item.startsWith('assets/')) ? Promise.reject(new Error('disk full')) : Promise.resolve()
      const end = await send(setImage(A1, RING2_HASH))
      expect(end).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(lines).toContain(`wishem: cannot write ${PATH1}: disk full`)
      expect(await text('state.json')).toBe(stateBefore)
      expect(await bytes(PATH1)).toEqual(RING)
    })

    it.skipIf(rootCannotLock)('writes no state.json when the commit of an asset file fails', async () => {
      await start({ withAsset: true })
      await addBytes(RING2)
      const stateBefore = await text('state.json')
      holdHook = async (paths) => {
        if (paths.some((item) => item.startsWith('assets/'))) {
          await chmod(assetPath('assets'), 0o555)
          locked.push(assetPath('assets'))
        }
      }
      const end = await send(setImage(A1, RING2_HASH))
      expect(end).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(lines.some((line) => line.startsWith(`wishem: cannot write ${PATH1}: `))).toBe(true)
      expect(await text('state.json')).toBe(stateBefore)
      expect(await bytes(PATH1)).toEqual(RING)
    })
  })
  describe('The line for a hash with no bytes', () => {
    it('prints the line one time for two write jobs', async () => {
      await start({ withAsset: true, hidden: false })
      await addBytes(GIF)
      await send(setImage(A1, GIF_HASH))
      await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Again' }))
      expect(lines.filter((line) => line.includes('the hidden store has no bytes'))).toHaveLength(1)
    })
  })

  describe('The put of bytes', () => {
    const data = new TextEncoder().encode('hello')

    it('gives the asset file of a value, with the name of the put', async () => {
      await start()
      const kept = nextWrite()
      await storage.bytes?.put(RING, { name: 'Hero' })
      await kept
      expect(storage.bytes?.fileOf(A1, cid(A1, CT_IMG), FLD_BYTES)).toBeUndefined()
      await send(inputs.addAsset(asset(A1, RING_HASH)))
      expect(storage.bytes?.fileOf(A1, cid(A1, CT_IMG), FLD_BYTES)).toBe('assets/hero.png')
    })

    it('keeps the media type option and gives the same entry for a second put of the same bytes', async () => {
      await start()
      const first = await storage.bytes?.put(data, { mediaType: 'text/plain' })
      const second = await storage.bytes?.put(data)
      expect(first).toMatchObject({ ok: true, entry: { mediaType: 'text/plain' } })
      expect(second).toEqual(first)
      expect(filesInputs()).toHaveLength(1)
    })

    it('runs the next put after a put that fails', async () => {
      await start()
      const stored = storage.bytes
      if (stored === undefined) {
        throw new Error('the storage has no bytes API')
      }
      await rm(assetPath('.wishem'), { recursive: true, force: true })
      await writeFile(assetPath('.wishem'), 'x')
      await expect(stored.put(data)).rejects.toThrow()
      await rm(assetPath('.wishem'))
      await expect(stored.put(data)).resolves.toMatchObject({ ok: true })
    })
  })
})
