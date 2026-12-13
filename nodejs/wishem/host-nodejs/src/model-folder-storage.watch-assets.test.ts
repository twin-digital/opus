import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { byteIndexInputs, createByteIndex, createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Component, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssetFileEdit, ModelBytes } from './model-bytes.js'
import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetScan, AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { gif, RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const actualRead = (await vi.importActual<typeof import('./read-model-folder.js')>('./read-model-folder.js'))
  .readModelFolder

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const CT_LBL = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const CT_DUP = 'ct_6c7d8e9f-0a1b-4c2d-8e3f-4a5b6c7d8e9f'
const FLD_TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const PATH1 = 'assets/image-5f0e1d2c.png'
const GIF = gif(2, 3)
const GIF_HASH = contentHash(GIF)
const ABC = new Uint8Array(Buffer.from('abc'))
const ABC_HASH = contentHash(ABC)
const LIMIT_MS = 4000

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const labelType = { id: CT_LBL, label: 'Label', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] }
const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const stepType = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
const dupType = { id: CT_DUP, label: 'Label', fields: [] }
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const entityComponents = (list?: string[]): Component[] => [
  comp(E1, CT_LBL, { [FLD_TITLE]: 'Hi' }),
  ...(list ? [comp(E1, CT_STEP, { [FLD_IMAGES]: list.map((hash) => ({ image: hash, notes: {} })) })] : []),
]
const asset = (id: string, hash: string) => ({ id, enabled: true, components: [image(id, hash)] })
const mapEntry = (id: string, assetPath = PATH1) => ({
  path: assetPath,
  asset: id,
  component: cid(id, CT_IMG),
  field: FLD_BYTES,
})

describe('the storage subsystem watches the asset files', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  const inputs = storeInputs()
  const bytesInputs = byteIndexInputs('bytes')
  const scans: AssetScan[] = []
  const writes: AssetWrite[] = []
  const idles: number[] = []
  let waiters: (() => void)[] = []

  const store = () => hub.read().store as Model
  const part = () => hub.read().bytes as ByteIndexPart
  const filesInputs = () => hub.record().filter((input) => input.source === 'files')
  const assetPath = (name: string) => path.join(folder, name)
  const text = (name: string) => readFile(assetPath(name), 'utf8')
  const bytes = async (name: string) => new Uint8Array(await readFile(assetPath(name)))
  const reads: unknown[] = []

  /**
   * Resolves when `done` is true. Rejects at the limit.
   */
  const until = (done: () => boolean, what: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no ${what}`))
      }, LIMIT_MS)
      const check = () => {
        if (done()) {
          clearTimeout(timer)
          resolve()
        } else {
          waiters.push(check)
        }
      }
      check()
    })
  /**
   * Resolves when `list` is longer than `count`.
   */
  const growth = (list: readonly unknown[], count: number) => until(() => list.length > count, 'end of a job')
  const notify = () => {
    waiters.splice(0).forEach((waiter) => {
      waiter()
    })
  }

  /**
   * Runs the action, and waits for the end of the next scan after it.
   */
  const scanAfter = async (action: () => Promise<unknown>) => {
    const count = scans.length
    await action()
    await growth(scans, count)
    return scans[count]
  }
  /**
   * Saves a stray file in assets/ and waits for its scan. Earlier jobs end before it.
   */
  const strayScan = (name: string) => scanAfter(() => save(`assets/${name}`, 'stray'))
  /**
   * Runs the action, and waits for the first write after it that `match` accepts.
   */
  const writeAfter = async (action: () => Promise<unknown>, match: (write: AssetWrite) => boolean) => {
    const count = writes.length
    await action()
    await until(() => writes.slice(count).some(match), 'write of the action')
    return writes.slice(count).find(match) as AssetWrite
  }

  /**
   * Writes a file in one step: a temporary file and a rename.
   */
  const save = async (name: string, data: Uint8Array | string) => {
    const temporary = assetPath(`${path.dirname(name)}/.${path.basename(name)}.part`)
    await writeFile(temporary, data)
    await rename(temporary, assetPath(name))
  }

  const bytesOf = (data: Uint8Array) => describeBytes(data)

  interface StartOptions {
    /**
     * The assets of the model, each with the hash and the asset file. Default file: `PATH1`.
     */
    assets?: [string, string, string?][]
    /**
     * The model has no asset file and a map entry that `restores` holds.
     */
    restore?: boolean
    edits?: AssetFileEdit[]
    /**
     * The files of `assets/`. Default: `PATH1` with `RING`.
     */
    present?: Record<string, Uint8Array>
    /**
     * The byte index holds only these bytes. Default: the bytes of each asset.
     */
    indexed?: Uint8Array[]
    /**
     * The bytes of the hidden store.
     */
    hidden?: Uint8Array[]
    warningInModel?: boolean
    watch?: boolean
    /**
     * The entity has a component with an `image-list` value of these hashes.
     */
    list?: string[]
  }

  const start = async ({
    assets = [],
    restore = false,
    edits = [],
    present,
    indexed,
    hidden = [RING, RING2],
    warningInModel = false,
    watch = true,
    list,
  }: StartOptions = {}) => {
    const definitions = [imageType, labelType, ...(list ? [stepType] : []), ...(warningInModel ? [dupType] : [])]
    await mkdir(assetPath('definitions'), { recursive: true })
    for (const definition of definitions) {
      await writeFile(assetPath(`definitions/${definition.id}.json`), JSON.stringify(definition))
    }
    const model = {
      definitions,
      entities: [{ id: E1, enabled: true, components: entityComponents(list) }],
      assets: assets.map(([id, hash]) => asset(id, hash)),
    } as unknown as Model
    await writeFile(
      assetPath('state.json'),
      JSON.stringify(
        assets.length > 0 ? { entities: model.entities, assets: model.assets } : { entities: model.entities },
      ),
    )
    const hiddenStore = createByteStore({ folder })
    for (const data of hidden) {
      await hiddenStore.write(data)
    }
    const files =
      present ??
      (assets.length > 0 && !restore ?
        Object.fromEntries(
          assets.map(([, hash, file = PATH1]) => [
            file,
            [RING, RING2].find((data) => contentHash(data) === hash) ?? RING,
          ]),
        )
      : {})
    if (Object.keys(files).length > 0) {
      await mkdir(assetPath('assets'))
      for (const [name, data] of Object.entries(files)) {
        await writeFile(assetPath(name), data)
      }
    }
    const map = assets.map(([id, , file]) => mapEntry(id, file))
    if (assets.length > 0) {
      await writeFile(assetPath('asset-files.json'), `${JSON.stringify({ files: map }, null, 2)}\n`)
    }
    const indexedBytes =
      indexed ?? assets.map(([, hash]) => [RING, RING2].find((data) => contentHash(data) === hash) ?? RING)
    const entries: ByteIndexPart = Object.fromEntries(
      indexedBytes.map((data) => [contentHash(data), bytesOf(data)] as const),
    )
    const firstBytes: ModelBytes = {
      entries,
      files: new Map(
        assets.length > 0 && !restore ? assets.map(([, hash, file = PATH1]) => [file, hash] as const) : [],
      ),
      existing: new Set(),
      byteFiles: new Map(),
      map: restore ? [] : map,
      edits,
      restores: restore ? map : [],
      held: map,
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
        createStore({ model: checked.model, byteIndex: 'bytes' }),
      ],
    })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: checked.model,
      log: (line) => {
        lines.push(line)
        notify()
      },
      byteIndex: 'bytes',
      firstBytes,
      onIdle: () => {
        idles.push(scans.length * 100 + writes.length)
        notify()
      },
      onAssetScan: (scan) => {
        scans.push(scan)
        notify()
      },
      onAssetWrite: (write) => {
        writes.push(write)
        notify()
      },
    })
    hub.start()
    client = hub.attach({ id: 'client', kind: 'input' })
    if (watch) {
      // The first scan and the first write job end before the test goes on.
      const scanned = growth(scans, 0)
      const written = growth(writes, 0)
      storage.watch()
      await Promise.all([scanned, written])
    }
  }

  beforeEach(() => {
    lines = []
    scans.length = 0
    writes.length = 0
    idles.length = 0
    waiters = []
    reads.length = 0
    vi.mocked(readModelFolder).mockReset()
    vi.mocked(readModelFolder).mockImplementation(async (...args) => {
      reads.push(args)
      notify()
      return actualRead(...args)
    })
  })

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-watch-assets-'))
  })

  afterEach(async () => {
    await storage.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    await rm(folder, { recursive: true, force: true })
  })

  describe('The storage subsystem watches the asset files', () => {
    it('calls onIdle after the scan of an asset file and after the write job that follows a save', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await until(() => idles.length > 0, 'idle')
      const before = idles.length
      await scanAfter(() => save(PATH1, RING2))
      await until(() => idles.length > before && idles.length >= 1 && writes.length > 0, 'idle after the scan')
      expect(idles.at(-1)).toBeGreaterThan(idles[before - 1])
    })

    it('sends bytes/add and then set-field for a save of new bytes', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const scan = await scanAfter(() => save(PATH1, RING2))
      expect(scan.read).toEqual([PATH1])
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/set-field'])
      expect(filesInputs()[0].payload).toMatchObject({ hash: RING2_HASH, mediaType: 'image/png', width: 3, height: 1 })
      expect(filesInputs()[1].payload).toEqual({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: RING2_HASH })
      expect(part()[RING2_HASH]).toMatchObject({ width: 3, height: 1 })
      expect(scan.submitted).toHaveLength(2)
      expect(existsSync(assetPath(`.wishem/blobs/${RING2_HASH}`))).toBe(true)
      expect(await bytes(PATH1)).toEqual(RING2)
    })

    it('reads the file and sends no input for a save of the same bytes', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const scan = await scanAfter(() => save(PATH1, RING))
      expect(scan).toEqual({ read: [PATH1], submitted: [] })
      expect(filesInputs()).toEqual([])
    })

    it('sends one set-field for the value of the saved file of two equal files', async () => {
      const PATH2 = 'assets/image-6a1b2c3d.png'
      await start({
        assets: [
          [A1, RING_HASH],
          [A2, RING_HASH, PATH2],
        ],
      })
      await scanAfter(() => save(PATH2, RING2))
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/set-field'])
      const values = store().assets.map((item) => (item.components[0].fields as Record<string, string>)[FLD_BYTES])
      expect(values).toEqual([RING_HASH, RING2_HASH])
      expect(await bytes(PATH1)).toEqual(RING)
    })

    it('sends no add for bytes that the byte index has', async () => {
      await start({ assets: [[A1, RING_HASH]], indexed: [RING, RING2] })
      await scanAfter(() => save(PATH1, RING2))
      expect(filesInputs().map((input) => input.type)).toEqual(['store/set-field'])
    })

    it('watches assets/ that appears after the start', async () => {
      await start()
      await client.submit(bytesInputs.add({ hash: RING_HASH, ...bytesOf(RING) }))
      await writeAfter(
        () => client.submit(inputs.addAsset(asset(A1, RING_HASH))),
        (write) => write.written.length > 0,
      )
      expect(existsSync(assetPath(PATH1))).toBe(true)
      const scan = await scanAfter(() => save(PATH1, RING2))
      expect(scan.submitted.map((input) => input.type)).toEqual(['bytes/add', 'store/set-field'])
      expect(store().assets[0].components[0].fields).toEqual({ [FLD_BYTES]: RING2_HASH })
    })
  })

  describe('A write of an asset file does not come back as a change', () => {
    it('sends no input for the scan after the write of an asset file', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await client.submit(bytesInputs.add({ hash: RING2_HASH, ...bytesOf(RING2) }))
      const scan = await scanAfter(() =>
        client.submit(inputs.setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: RING2_HASH })),
      )
      expect(await bytes(PATH1)).toEqual(RING2)
      expect(scan.submitted).toEqual([])
      expect(filesInputs()).toEqual([])
    })

    it('starts no read of state.json for asset-files.json and its temporary file', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const before = reads.length
      await writeFile(assetPath('asset-files.json'), await text('asset-files.json'))
      await writeFile(assetPath('.asset-files.json.0a1b2c3d.tmp'), 'x')
      await rm(assetPath('.asset-files.json.0a1b2c3d.tmp'))
      await strayScan('zz.png')
      expect(reads).toHaveLength(before)
      await save('state.json', await text('state.json'))
      await until(() => reads.length > before, 'read of state.json')
    })

    it('does not print the warning of the model again for the first asset file of a folder', async () => {
      await start({ assets: [[A1, RING_HASH]], restore: true, warningInModel: true })
      expect(await bytes(PATH1)).toEqual(RING)
      await strayScan('zz.png')
      const warnings = lines.filter((line) => line.includes('warning') && !line.includes('no asset has this file'))
      expect(warnings).toEqual([])
    })

    it('sends the new bytes of a file in the edits of the start with add and set-field', async () => {
      await start({
        assets: [
          [A1, RING_HASH],
          [A2, RING_HASH],
        ],
        present: { [PATH1]: RING2 },
        edits: [{ path: PATH1, hash: RING2_HASH }],
        hidden: [RING],
        watch: false,
      })
      const scanned = growth(scans, 0)
      storage.watch()
      await scanned
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/set-field', 'store/set-field'])
      expect(part()[RING2_HASH]).toBeDefined()
      expect(existsSync(assetPath(`.wishem/blobs/${RING2_HASH}`))).toBe(true)
    })
  })

  describe('A save that the store refuses keeps the file', () => {
    it('prints the problem and the last correct model, keeps the file, and sends no input again', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const scan = await scanAfter(() => save(PATH1, 'text'))
      expect(scan.submitted.map((input) => input.type)).toEqual(['bytes/add', 'store/set-field'])
      const problem = lines.find((line) => line.startsWith(`wishem: problem in ${PATH1}:`))
      expect(problem).toContain('application/octet-stream')
      expect(problem).toContain('image/*')
      expect(lines).toContain('wishem: the last correct model stays')
      expect(store().assets[0].components[0].fields).toEqual({ [FLD_BYTES]: RING_HASH })
      expect(await text(PATH1)).toBe('text')

      const count = lines.length
      const again = await scanAfter(() => save(PATH1, 'text'))
      expect(again.submitted).toEqual([])
      expect(lines).toHaveLength(count)
      expect(await text(PATH1)).toBe('text')
    })

    it('sends the refused bytes again after the file returns to the known bytes', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await scanAfter(() => save(PATH1, 'text'))
      await scanAfter(() => save(PATH1, RING))
      const scan = await scanAfter(() => save(PATH1, 'text'))
      expect(scan.submitted.map((input) => input.type)).toEqual(['store/set-field'])
    })

    it('sends the refused bytes again after an accepted save of other bytes', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await scanAfter(() => save(PATH1, 'text'))
      await scanAfter(() => save(PATH1, RING2))
      await strayScan('zz.png')
      const scan = await scanAfter(() => save(PATH1, 'text'))
      expect(scan.submitted.map((input) => input.type)).toEqual(['store/set-field'])
    })
  })

  describe('A removed asset removes its file', () => {
    it('removes the file of the last asset, and warns for a later save of its name', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const end = await writeAfter(
        () => client.submit(inputs.removeAsset(A1)),
        (write) => write.removed.length > 0,
      )
      expect(end.removed).toEqual([PATH1])
      expect(existsSync(assetPath(PATH1))).toBe(false)
      await strayScan('zz.png')
      await scanAfter(() => save(PATH1, 'again'))
      expect(lines).toContain(`wishem: warning in ${PATH1}: no asset has this file, so it is ignored`)
    })
  })

  describe('A removed asset file is written again', () => {
    it('writes the file from the hidden store and sends no input', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const end = await writeAfter(
        () => rm(assetPath(PATH1)),
        (write) => write.written.length > 0,
      )
      expect(end.written).toEqual([PATH1])
      expect(await bytes(PATH1)).toEqual(RING)
      expect(filesInputs()).toEqual([])
    })
  })

  describe('A file in assets that no asset has is ignored', () => {
    it('prints one warning for two saves of a name, and none for a name that starts with a dot', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await scanAfter(() => save('assets/notes.png', 'one'))
      await scanAfter(() => save('assets/notes.png', 'two'))
      const scan = await scanAfter(async () => {
        await writeFile(assetPath('assets/.hidden.png'), 'x')
        await save('assets/other.png', 'x')
      })
      expect(scan.read).toEqual(['assets/other.png'])
      const warned = lines.filter((line) => line.includes('no asset has this file'))
      expect(warned).toEqual([
        'wishem: warning in assets/notes.png: no asset has this file, so it is ignored',
        'wishem: warning in assets/other.png: no asset has this file, so it is ignored',
      ])
      expect(filesInputs()).toEqual([])
    })

    it('reads no file that starts with a dot in the first scan', async () => {
      await start({ assets: [[A1, RING_HASH]], present: { [PATH1]: RING, 'assets/.hidden.png': ABC } })
      expect(scans[0].read).toEqual([PATH1])
    })

    it('prints no warning for a new file that a value holds', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      const scan = await scanAfter(() => save('assets/copy.png', RING))
      expect(scan.read).toEqual(['assets/copy.png'])
      expect(lines.filter((line) => line.includes('no asset has this file'))).toEqual([])
      expect(filesInputs()).toEqual([])
    })

    it('does not write again a removed file that no value holds', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await scanAfter(() => save('assets/notes.png', 'one'))
      const count = writes.length
      const scan = await scanAfter(() => rm(assetPath('assets/notes.png')))
      expect(scan.submitted).toEqual([])
      await strayScan('zz.png')
      expect(writes).toHaveLength(count)
      expect(await readdir(assetPath('assets'))).toEqual(['image-5f0e1d2c.png', 'zz.png'])
    })
  })

  describe('A read of state.json adds the entries of its hashes', () => {
    const setState = (hash: string) =>
      save('state.json', JSON.stringify({ entities: store().entities, assets: [asset(A1, hash)] }))

    it('adds the entry of a hash of the hidden store, and then writes the asset file', async () => {
      await start({ assets: [[A1, RING2_HASH]], present: { [PATH1]: RING2 }, indexed: [RING2] })
      expect(part()[RING_HASH]).toBeUndefined()
      const end = await writeAfter(
        () => setState(RING_HASH),
        (write) => write.written.length > 0,
      )
      expect(end.written).toEqual([PATH1])
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/replace-model'])
      expect(filesInputs()[0].payload).toMatchObject({ hash: RING_HASH, mediaType: 'image/png' })
      expect(await bytes(PATH1)).toEqual(RING)
    })

    it('adds the entry of a hash that a new file of assets holds', async () => {
      await start({ assets: [[A1, RING_HASH]], present: { [PATH1]: RING, 'assets/extra.gif': GIF } })
      await writeAfter(
        () => setState(GIF_HASH),
        (write) => write.written.length > 0,
      )
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/replace-model'])
      expect(part()[GIF_HASH]).toMatchObject({ mediaType: 'image/gif', width: 2, height: 3 })
      expect(existsSync(assetPath(`.wishem/blobs/${GIF_HASH}`))).toBe(true)
    })

    it('adds the entry of the hash of a changed item, and then replaces the model', async () => {
      await start({ list: [RING_HASH], indexed: [RING], hidden: [RING, GIF] })
      expect(part()[GIF_HASH]).toBeUndefined()
      const entity = { id: E1, enabled: true, components: entityComponents([GIF_HASH]) }
      await save('state.json', JSON.stringify({ entities: [entity] }))
      await until(() => filesInputs().length >= 2, 'inputs of the read')
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/replace-model'])
      expect(filesInputs()[0].payload).toMatchObject({ hash: GIF_HASH, mediaType: 'image/gif' })
      expect(part()[GIF_HASH]).toMatchObject({ width: 2, height: 3 })
    })

    it('does not adopt the bytes of a file that starts with a dot', async () => {
      await start({ assets: [[A1, RING_HASH]], present: { [PATH1]: RING, 'assets/.extra.gif': GIF } })
      await setState(GIF_HASH)
      await until(() => lines.includes('wishem: the last correct model stays'), 'line of the refusal')
      expect(filesInputs()).toEqual([])
      expect(part()[GIF_HASH]).toBeUndefined()
    })

    it('adds no entry for a hash in a field that is not a bytes field', async () => {
      await start({ assets: [[A1, RING_HASH]], present: { [PATH1]: RING, 'assets/extra.gif': GIF } })
      const titled = [{ id: E1, enabled: true, components: [comp(E1, CT_LBL, { [FLD_TITLE]: GIF_HASH })] }]
      await save('state.json', JSON.stringify({ entities: titled, assets: [asset(A1, RING_HASH)] }))
      await until(() => store().entities[0].components[0].fields[FLD_TITLE] === GIF_HASH, 'new title')
      expect(filesInputs().map((input) => input.type)).toEqual(['store/replace-model'])
      expect(part()[GIF_HASH]).toBeUndefined()
    })

    it('keeps the part and names state.json for a hash that neither holds', async () => {
      await start({ assets: [[A1, RING_HASH]] })
      await setState(ABC_HASH)
      await until(() => lines.includes('wishem: the last correct model stays'), 'line of the refusal')
      expect(lines.some((line) => line.startsWith('wishem: problem in state.json:'))).toBe(true)
      expect(filesInputs()).toEqual([])
      expect(part()[ABC_HASH]).toBeUndefined()
      expect(store().assets[0].components[0].fields).toEqual({ [FLD_BYTES]: RING_HASH })
    })
  })
})
