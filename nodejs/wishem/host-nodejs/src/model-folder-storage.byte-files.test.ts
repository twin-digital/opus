import { execFile } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync, watch } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { byteIndexInputs, createByteIndex, createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Component, Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import { readModelBytes } from './model-bytes.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { gif, RING, RING2 } from './test/bytes.js'
import { cid, comp } from './test/components.js'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, watch: vi.fn(actual.watch) }
})

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, rename: vi.fn(actual.rename), rm: vi.fn(actual.rm) }
})

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const actualFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
const actualWatch = (await vi.importActual<typeof import('node:fs')>('node:fs')).watch

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const CT_LBL = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD_TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const E2 = 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const LIMIT_MS = 4000
const GIT_LIMIT_MS = 10_000

/** The first image of the fixture `image-list`. */
const B1 = RING
/** The second image of the fixture `image-list`. */
const B2 = RING2
const B3 = gif(2, 3)
const B4 = gif(3, 2)
/** An SVG with `\r\n` line ends. */
const B5 = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg">\r\n<rect width="1" height="1"/>\r\n</svg>\r\n',
)
const H1 = contentHash(B1)
const H2 = contentHash(B2)
const H3 = contentHash(B3)
const H4 = contentHash(B4)
const H5 = contentHash(B5)
const GITATTRIBUTES = '* -text\n'

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const stepType = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
const labelType = { id: CT_LBL, label: 'Label', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] }
const definitions = [imageType, stepType, labelType]
const items = (...hashes: string[]) => hashes.map((image) => ({ image, notes: {} }))
const steps = (owner: string, ...hashes: string[]): Component =>
  comp(owner, CT_STEP, { [FLD_IMAGES]: items(...hashes) })
const title = (owner: string, text: string): Component => comp(owner, CT_LBL, { [FLD_TITLE]: text })
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })

const describeSvg = (data: Uint8Array) => describeBytes(data, { extension: '.svg' })

interface StartOptions {
  /** The images of the step component of the entity `E1`. Default: none. */
  list?: string[]
  /** A `bytes` value of the entity `E2`. */
  value?: string
  /** An asset with a `bytes` value. */
  asset?: string
  /** The files of the model folder before the start. */
  files?: Record<string, Uint8Array | string>
  /** The bytes of the hidden store. */
  hidden?: Uint8Array[]
  byteIndex?: boolean
  /** Starts the watch and waits for the first write job. Default `true`. */
  watch?: boolean
  holdWrite?: (paths: readonly string[]) => void
}

describe('the storage subsystem and the byte files', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  const inputs = storeInputs()
  const bytesInputs = byteIndexInputs('bytes')
  const writes: AssetWrite[] = []
  let waiters: ((write: AssetWrite) => void)[] = []
  let idlers: (() => void)[] = []

  const at = (name: string) => path.join(folder, name)
  const exists = (name: string) =>
    stat(at(name)).then(
      () => true,
      () => false,
    )
  const read = async (name: string) => new Uint8Array(await readFile(at(name)))
  const names = (name: string) => readdir(at(name)).then((list) => list.sort())
  const store = () => hub.read().store as Model
  const part = () => hub.read().bytes as ByteIndexPart
  const filesInputs = () => hub.record().filter((input) => input.source === 'files')
  const put = async (name: string, data: Uint8Array | string) => {
    await mkdir(path.dirname(at(name)), { recursive: true })
    await writeFile(at(name), data)
  }

  const reads = () => vi.mocked(readModelFolder).mock.calls.length

  /** Resolves at the first idle of the storage subsystem where `done` is true. */
  const nextIdle = (done: () => boolean = () => true) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('no idle storage subsystem'))
      }, LIMIT_MS)
      const check = () => {
        if (done()) {
          clearTimeout(timer)
          resolve()
        } else {
          idlers.push(check)
        }
      }
      idlers.push(check)
    })

  /** Resolves when the hub applies an input of the type. */
  const applied = (type: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no input ${type}`))
      }, LIMIT_MS)
      hub.attach({ id: 'observer', kind: 'output' }).subscribe((event) => {
        if (event.type === 'applied' && event.input.type === type) {
          clearTimeout(timer)
          resolve()
        }
      })
    })

  /** Makes each rename onto the file fail. */
  const failRename = (name: string) => {
    vi.mocked(rename).mockImplementation((from, to) =>
      String(to) === at(name) ? Promise.reject(new Error('disk full')) : actualFs.rename(from, to),
    )
  }

  /** Resolves with the next end of a write job. */
  const nextWrite = () =>
    new Promise<AssetWrite>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('no end of a write job'))
      }, LIMIT_MS)
      waiters.push((write) => {
        clearTimeout(timer)
        resolve(write)
      })
    })

  /** Submits an input, and waits for the end of the write job of its write. */
  const send = async (input: Parameters<Port['submit']>[0]) => {
    const done = nextWrite()
    const result = await client.submit(input)
    expect(result.ok).toBe(true)
    return done
  }

  /** Puts bytes in the hidden store and in the byte index. */
  const addBytes = async (data: Uint8Array, extension?: string) => {
    await createByteStore({ folder }).write(data)
    await send(bytesInputs.add({ hash: contentHash(data), ...describeBytes(data, { extension }) }))
  }

  const setList = (owner: string, ...hashes: string[]) =>
    inputs.setField({ component: cid(owner, CT_STEP), field: FLD_IMAGES, value: items(...hashes) })

  const start = async ({
    list = [],
    value,
    asset,
    files = {},
    hidden = [],
    byteIndex = true,
    watch = true,
    holdWrite,
  }: StartOptions = {}) => {
    const model = {
      definitions,
      entities: [
        { id: E1, enabled: true, components: [title(E1, 'Hi'), steps(E1, ...list)] },
        ...(value === undefined ? [] : [{ id: E2, enabled: true, components: [image(E2, value)] }]),
      ],
      assets: asset === undefined ? [] : [{ id: A1, enabled: true, components: [image(A1, asset)] }],
    } as unknown as Model
    for (const definition of definitions) {
      await put(`definitions/${definition.id}.json`, JSON.stringify(definition))
    }
    await put('state.json', JSON.stringify({ entities: model.entities, assets: model.assets }))
    for (const [name, data] of Object.entries(files)) {
      await put(name, data)
    }
    for (const data of hidden) {
      await createByteStore({ folder }).write(data)
    }
    const checked = validateModel(model)
    if (!checked.ok) {
      throw new Error('the fixture is not correct')
    }
    const firstBytes = await readModelBytes(folder, checked.model)
    lines.push(...firstBytes.warnings.map((warning) => `warning ${warning.source ?? ''}`))
    hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries: firstBytes.entries }),
        createStore({ model: checked.model, ...(byteIndex ? { byteIndex: 'bytes' } : {}) }),
      ],
    })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: checked.model,
      log: (line) => lines.push(line),
      ...(byteIndex ? { byteIndex: 'bytes', firstBytes } : {}),
      ...(holdWrite === undefined ?
        {}
      : {
          holdWrite: (paths) => {
            holdWrite(paths)
            return Promise.resolve()
          },
        }),
      onIdle: () => {
        idlers.splice(0).forEach((check) => {
          check()
        })
      },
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
      const first = nextWrite()
      storage.watch()
      return first
    }
    return undefined
  }

  beforeEach(async () => {
    lines = []
    writes.length = 0
    waiters = []
    idlers = []
    vi.mocked(watch).mockReset()
    vi.mocked(watch).mockImplementation(actualWatch)
    vi.mocked(rename).mockReset()
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(rm).mockReset()
    vi.mocked(rm).mockImplementation(actualFs.rm)
    vi.mocked(readModelFolder).mockClear()
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-byte-files-'))
  })

  afterEach(async () => {
    vi.useRealTimers()
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(rm).mockImplementation(actualFs.rm)
    await storage.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    await rm(folder, { recursive: true, force: true })
  })

  describe('Each value with no asset file has a byte file', () => {
    it('writes the byte file of an item image of an entity, and no asset file', async () => {
      await start()
      await addBytes(B3)
      const end = await send(setList(E1, H3))
      expect(end).toEqual({
        written: [],
        removed: [],
        bytesWritten: [`bytes/${H3}.gif`],
        bytesRemoved: [],
        held: false,
      })
      expect(await read(`bytes/${H3}.gif`)).toEqual(B3)
      expect(await exists('assets')).toBe(false)
      expect(await exists('asset-files.json')).toBe(false)
    })

    it('writes the byte file of a bytes value of an entity', async () => {
      await start()
      await addBytes(B1)
      const end = await send(inputs.addEntity({ id: E2, enabled: true, components: [image(E2, H1)] }))
      expect(end.bytesWritten).toEqual([`bytes/${H1}.png`])
      expect(end.written).toEqual([])
      expect(await read(`bytes/${H1}.png`)).toEqual(B1)
      expect(await exists('assets')).toBe(false)
    })

    it('writes the byte file of an item image of an asset', async () => {
      await start()
      await addBytes(B3)
      const asset = { id: A1, enabled: true, components: [steps(A1, H3)] }
      const end = await send(inputs.addAsset(asset))
      expect(end.bytesWritten).toEqual([`bytes/${H3}.gif`])
      expect(await exists('assets')).toBe(false)
    })

    it('writes also a byte file for an item image that an asset file holds', async () => {
      await start({
        asset: H1,
        files: { 'assets/ring.png': B1 },
        hidden: [B1],
        list: [],
      })
      expect(await exists(`bytes/${H1}.png`)).toBe(false)
      const end = await send(setList(E1, H1))
      expect(end.bytesWritten).toEqual([`bytes/${H1}.png`])
      expect(await names('assets')).toEqual(['ring.png'])
    })

    it('writes no byte file for a bytes value of an asset that no item and no entity names', async () => {
      await start({ asset: H1, files: { 'assets/ring.png': B1 } })
      expect(await exists('bytes')).toBe(false)
      expect(writes.at(-1)?.bytesWritten).toEqual([])
    })

    it('uses the extension of the media type of the byte index entry', async () => {
      await start()
      await addBytes(B5, '.svg')
      const end = await send(setList(E1, H5))
      expect(end.bytesWritten).toEqual([`bytes/${H5}.svg`])
      expect(part()[H5]).toEqual(describeSvg(B5))
    })
  })

  describe('The write job keeps the byte files', () => {
    it('writes the byte file before state.json, removes the old file after it, and keeps the hidden store', async () => {
      const seen: { state: boolean; added: boolean; old: boolean }[] = []
      await start({
        list: [H1],
        files: { [`bytes/${H1}.png`]: B1, 'bytes/.gitattributes': GITATTRIBUTES },
        hidden: [B1],
        holdWrite: (paths) => {
          if (paths.length === 1 && paths[0] === 'state.json') {
            seen.push({
              state: true,
              added: existsSync(at(`bytes/${H3}.gif`)),
              old: existsSync(at(`bytes/${H1}.png`)),
            })
          }
        },
      })
      await addBytes(B3)
      const end = await send(setList(E1, H3))
      expect(seen).toEqual([{ state: true, added: true, old: true }])
      expect(end.bytesWritten).toEqual([`bytes/${H3}.gif`])
      expect(end.bytesRemoved).toEqual([`bytes/${H1}.png`])
      expect(await exists(`bytes/${H1}.png`)).toBe(false)
      expect(await read(`.wishem/blobs/${H1}`)).toEqual(B1)
    })

    it('removes the asset files before the byte files', async () => {
      await start({
        asset: H1,
        list: [H2],
        files: { 'assets/ring.png': B1, [`bytes/${H2}.png`]: B2 },
        hidden: [B1, B2],
      })
      const order: string[] = []
      vi.mocked(rm).mockImplementation(async (target, options) => {
        await actualFs.rm(target, options)
        const name = path.relative(folder, String(target))
        if (name.startsWith('assets/') || name.startsWith('bytes/')) {
          order.push(name)
        }
      })
      const entity = { id: E1, enabled: true, components: [title(E1, 'Hi'), steps(E1)] }
      await send(inputs.replaceModel({ ...store(), entities: [entity], assets: [] }))
      expect(order).toEqual(['assets/ring.png', `bytes/${H2}.png`])
    })

    it('does not read again a byte file that it knows as correct', async () => {
      await start({ list: [H3], files: { [`bytes/${H3}.gif`]: B3 }, hidden: [B3] })
      await put(`bytes/${H3}.gif`, B4)
      const end = await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Other' }))
      expect(end.bytesWritten).toEqual([])
      expect(await read(`bytes/${H3}.gif`)).toEqual(B4)
    })

    it('reads again a file at the path of a byte file that it removed', async () => {
      await start({ list: [H3], files: { [`bytes/${H3}.gif`]: B3 }, hidden: [B3] })
      const removal = await send(setList(E1))
      expect(removal.bytesRemoved).toEqual([`bytes/${H3}.gif`])
      await put(`bytes/${H3}.gif`, B4)
      const end = await send(setList(E1, H3))
      expect(end.bytesWritten).toEqual([`bytes/${H3}.gif`])
      expect(await read(`bytes/${H3}.gif`)).toEqual(B3)
    })

    it('restores the files of an earlier list after a rewind', async () => {
      await start({
        list: [H1, H2],
        files: { [`bytes/${H1}.png`]: B1, [`bytes/${H2}.png`]: B2 },
        hidden: [B1, B2],
      })
      await addBytes(B3)
      const before = hub.record().at(-1)?.seq ?? 0
      const changed = await send(setList(E1, H3))
      expect(changed.bytesRemoved.sort()).toEqual([`bytes/${H1}.png`, `bytes/${H2}.png`].sort())
      const rewound = await send(hubInputs.rewind(before))
      expect(rewound.bytesWritten.sort()).toEqual([`bytes/${H1}.png`, `bytes/${H2}.png`].sort())
      expect(rewound.bytesRemoved).toEqual([`bytes/${H3}.gif`])
      expect(await names('bytes')).toEqual(['.gitattributes', `${H1}.png`, `${H2}.png`].sort())
    })

    it('writes again a byte file that a person removed, at the next job', async () => {
      await start({ list: [H3], hidden: [B3] })
      expect(await exists(`bytes/${H3}.gif`)).toBe(true)
      await rm(at(`bytes/${H3}.gif`))
      const end = await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Other' }))
      expect(end.bytesWritten).toEqual([`bytes/${H3}.gif`])
      expect(await read(`bytes/${H3}.gif`)).toEqual(B3)
    })

    it('removes the file of a hash that no value names, and keeps the other names', async () => {
      const first = await start({
        list: [H1],
        files: {
          [`bytes/${H1}.png`]: B1,
          [`bytes/${H4}.gif`]: B4,
          'bytes/notes.txt': 'notes',
          'bytes/.gitattributes': 'custom',
        },
        hidden: [B1],
      })
      expect(first?.bytesRemoved).toEqual([`bytes/${H4}.gif`])
      expect(await names('bytes')).toEqual(['.gitattributes', 'notes.txt', `${H1}.png`])
    })

    it('does not remove the byte file of a hash that a value of another kind needs', async () => {
      const first = await start({ list: [H1], value: H1, files: { [`bytes/${H1}.png`]: B1 }, hidden: [B1] })
      expect(first?.bytesRemoved).toEqual([])
      expect(await exists(`bytes/${H1}.png`)).toBe(true)
    })
  })

  describe('A failed write of a byte file stops the job', () => {
    it.each([
      ['a byte file', `bytes/${H3}.gif`, { 'bytes/.gitattributes': GITATTRIBUTES }],
      ['bytes/.gitattributes', 'bytes/.gitattributes', {}],
    ])('does not write state.json after a failed write of %s', async (_what, target, files) => {
      await start({ files })
      await addBytes(B3)
      const state = await read('state.json')
      failRename(target)
      const end = await send(setList(E1, H3))
      expect(lines).toContain(`wishem: cannot write ${target}: disk full`)
      expect(end.bytesWritten).toEqual([])
      expect(await exists(`bytes/${H3}.gif`)).toBe(false)
      expect(await read('state.json')).toEqual(state)
    })

    it('removes no byte file after a failed write in a job that does not write state.json', async () => {
      await start({
        watch: false,
        list: [H3],
        files: { [`bytes/${H4}.gif`]: B4, 'bytes/.gitattributes': GITATTRIBUTES },
        hidden: [B3],
      })
      failRename(`bytes/${H3}.gif`)
      const first = nextWrite()
      storage.watch()
      expect((await first).bytesRemoved).toEqual([])
      expect(await exists(`bytes/${H4}.gif`)).toBe(true)
    })
  })

  describe('A failed removal of a byte file does not stop the job', () => {
    it('prints a line, and removes the next byte file', async () => {
      const [folderHash, fileHash] = [H3, H4].sort()
      const first = await start({
        files: { [`bytes/${folderHash}.gif/keep`]: 'x', [`bytes/${fileHash}.gif`]: 'y' },
      })
      expect(lines.some((line) => line.startsWith(`wishem: cannot remove bytes/${folderHash}.gif: `))).toBe(true)
      expect(first?.bytesRemoved).toEqual([`bytes/${fileHash}.gif`])
      expect(await exists(`bytes/${fileHash}.gif`)).toBe(false)
    })
  })

  describe('The first write job removes the temporary files', () => {
    it('removes a temporary file of a stopped write', async () => {
      const first = await start({
        files: { [`bytes/.${H3}.gif.1a2b3c4d.tmp`]: 'part', 'bytes/.gitattributes': GITATTRIBUTES },
      })
      expect(first?.bytesRemoved).toEqual([])
      expect(await names('bytes')).toEqual(['.gitattributes'])
    })

    it('does not remove a temporary file at a later job', async () => {
      await start({ files: { 'bytes/.gitattributes': GITATTRIBUTES } })
      await put(`bytes/.${H3}.gif.1a2b3c4d.tmp`, 'part')
      await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Other' }))
      expect(await exists(`bytes/.${H3}.gif.1a2b3c4d.tmp`)).toBe(true)
    })
  })

  describe('A byte file with no bytes in the hidden store is not written', () => {
    it('prints one line for the hash, writes state.json, and writes no file of the hash', async () => {
      await start({ hidden: [B3] })
      await addBytes(B3)
      expect(part()[H4]).toBeUndefined()
      await send(bytesInputs.add({ hash: H4, ...describeBytes(B4) }))
      await send(setList(E1, H4, H3))
      await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Other' }))
      const line = `wishem: the hidden store has no bytes for ${H4}, so its byte file is not written`
      expect(lines.filter((item) => item === line)).toHaveLength(1)
      expect(await names('bytes')).toEqual(['.gitattributes', `${H3}.gif`])
      const state = JSON.parse(await readFile(at('state.json'), 'utf8')) as { entities: Model['entities'] }
      expect(JSON.stringify(state.entities)).toContain(H4)
    })
  })

  describe('The first write job writes the missing byte files', () => {
    it('writes the files of a project with the bytes only in the hidden store, and no asset file', async () => {
      const first = await start({ list: [H3], value: H4, hidden: [B3, B4] })
      expect([...(first?.bytesWritten ?? [])].sort()).toEqual([`bytes/${H3}.gif`, `bytes/${H4}.gif`].sort())
      expect(await read(`bytes/${H3}.gif`)).toEqual(B3)
      expect(await read(`bytes/${H4}.gif`)).toEqual(B4)
      expect(first?.written).toEqual([])
    })

    it('keeps the state.json text when the first job writes the byte files', async () => {
      await start({ watch: false, list: [H3], hidden: [B3] })
      const written = await read('state.json')
      const first = nextWrite()
      storage.watch()
      await first
      expect(await read('state.json')).toEqual(written)
      expect(await exists(`bytes/${H3}.gif`)).toBe(true)
    })

    it('writes no byte file next to an asset file that agrees', async () => {
      const first = await start({
        list: [H1],
        asset: H1,
        files: {
          [`bytes/${H1}.png`]: B1,
          'bytes/.gitattributes': GITATTRIBUTES,
          'assets/ring.png': B1,
        },
        hidden: [B1],
      })
      expect(first?.bytesWritten).toEqual([])
      expect(first?.bytesRemoved).toEqual([])
    })

    it('writes a byte file again that holds other bytes, next to an asset file', async () => {
      const first = await start({
        list: [H1],
        asset: H1,
        files: { [`bytes/${H1}.png`]: B2, 'assets/ring.png': B1 },
        hidden: [B1],
      })
      expect(first?.bytesWritten).toEqual([`bytes/${H1}.png`])
      expect(await read(`bytes/${H1}.png`)).toEqual(B1)
    })

    it('writes a byte file again that holds other bytes, with the hash of an entity value', async () => {
      const first = await start({ value: H1, files: { [`bytes/${H1}.png`]: B2 }, hidden: [B1] })
      expect(first?.bytesWritten).toEqual([`bytes/${H1}.png`])
      expect(await read(`bytes/${H1}.png`)).toEqual(B1)
      expect(lines).toContain(`warning bytes/${H1}.png`)
    })

    it('writes to the listed file of the hash, also with an extension of another media type', async () => {
      const first = await start({ value: H1, files: { [`bytes/${H1}.bin`]: B2 }, hidden: [B1] })
      expect(first?.bytesWritten).toEqual([`bytes/${H1}.bin`])
      expect(await names('bytes')).toEqual(['.gitattributes', `${H1}.bin`])
      expect(await read(`bytes/${H1}.bin`)).toEqual(B1)
    })
  })

  describe('The byte files keep their bytes in git', () => {
    it('writes bytes/.gitattributes before the first byte file', async () => {
      await start()
      await addBytes(B3)
      const order: string[] = []
      vi.mocked(rename).mockImplementation(async (from, to) => {
        await actualFs.rename(from, to)
        const name = path.relative(folder, String(to))
        if (name.startsWith('bytes/')) {
          order.push(name)
        }
      })
      await send(setList(E1, H3))
      expect(order).toEqual(['bytes/.gitattributes', `bytes/${H3}.gif`])
      expect(await read('bytes/.gitattributes')).toEqual(new TextEncoder().encode(GITATTRIBUTES))
    })

    it('writes bytes/.gitattributes for an existing project with byte files', async () => {
      const first = await start({ list: [H1], files: { [`bytes/${H1}.png`]: B1 }, hidden: [B1] })
      expect(first?.bytesWritten).toEqual([])
      expect(new TextDecoder().decode(await read('bytes/.gitattributes'))).toBe(GITATTRIBUTES)
    })

    it('does not change an existing .gitattributes', async () => {
      await start({ list: [H1], files: { [`bytes/${H1}.png`]: B1, 'bytes/.gitattributes': 'custom\n' }, hidden: [B1] })
      await addBytes(B3)
      await send(setList(E1, H3))
      expect(await read('bytes/.gitattributes')).toEqual(new TextEncoder().encode('custom\n'))
    })

    it('makes no bytes/ for a model with no needed hash', async () => {
      await start({ asset: H1, files: { 'assets/ring.png': B1 } })
      await send(inputs.setField({ component: cid(E1, CT_LBL), field: FLD_TITLE, value: 'Other' }))
      expect(await exists('bytes')).toBe(false)
    })

    it('keeps the bytes of an SVG with \\r\\n line ends in a clone with core.autocrlf=true', async () => {
      await start({ hidden: [B5] })
      await addBytes(B5, '.svg')
      await send(setList(E1, H5))
      const clone = path.join(folder, 'clone')
      const env = {
        PATH: process.env.PATH ?? '',
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        HOME: folder,
      }
      const git = (cwd: string, ...args: string[]) =>
        promisify(execFile)(
          'git',
          [
            '-c',
            'user.name=wishem',
            '-c',
            'user.email=wishem@example.invalid',
            '-c',
            'commit.gpgsign=false',
            '-c',
            'init.defaultBranch=main',
            '-c',
            'core.autocrlf=true',
            ...args,
          ],
          { cwd, env, timeout: GIT_LIMIT_MS, killSignal: 'SIGKILL' },
        )
      await git(folder, 'init', '-q')
      await writeFile(at('.gitignore'), '.wishem/\nclone/\n')
      await git(folder, 'add', '.')
      await git(folder, 'commit', '-q', '-m', 'project')
      await git(folder, 'clone', '-q', folder, clone)
      expect(await read(`clone/bytes/${H5}.svg`)).toEqual(B5)
      // An all-CRLF file survives the clone with no `-text`, so the test also reads the blob.
      const blob = await git(folder, 'cat-file', 'blob', `HEAD:bytes/${H5}.svg`)
      expect(blob.stdout).toBe(new TextDecoder().decode(B5))
    })
  })

  describe('The storage subsystem does not watch the byte files', () => {
    it('starts no read of state.json for an event of the name bytes', async () => {
      const listeners = new Map<string, (event: string, name: string) => void>()
      vi.mocked(watch).mockImplementation(((target: string, _options: unknown, listener: () => void) => {
        listeners.set(target, listener)
        return Object.assign(new EventEmitter(), { close: () => undefined })
      }) as unknown as typeof watch)
      await start({ watch: false })
      const ready = nextIdle(() => reads() === 1)
      storage.watch()
      await ready

      const settled = nextIdle()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      listeners.get(folder)?.('rename', 'bytes')
      vi.advanceTimersByTime(LIMIT_MS)
      listeners.get(folder)?.('change', 'state.json')
      vi.advanceTimersByTime(LIMIT_MS)
      vi.useRealTimers()
      await settled

      expect(reads()).toBe(2)
    })
  })

  describe('A hand edit to a hash of a byte file', () => {
    it('adds the entry of a hash that only a byte file holds, and writes it to the hidden store', async () => {
      await start({ list: [H1], files: { [`bytes/${H1}.png`]: B1 }, hidden: [B1] })
      await put(`bytes/${H4}.gif`, B4)
      expect(part()[H4]).toBeUndefined()
      const entity = {
        id: E1,
        enabled: true,
        components: [title(E1, 'Hi'), steps(E1, H4)],
      }
      await put('.state.json.part', JSON.stringify({ entities: [entity] }))
      const replaced = applied('store/replace-model')
      await rename(at('.state.json.part'), at('state.json'))
      await replaced
      expect(filesInputs().map((input) => input.type)).toEqual(['bytes/add', 'store/replace-model'])
      expect(filesInputs()[0].payload).toMatchObject({ hash: H4, mediaType: 'image/gif' })
      expect(await read(`.wishem/blobs/${H4}`)).toEqual(B4)
    })
  })

  describe('A storage subsystem with no byte index keeps no bytes', () => {
    it('writes no byte file', async () => {
      await start({ byteIndex: false, watch: false, list: [H3], hidden: [B3] })
      const settled = nextIdle(() => reads() >= 1)
      storage.watch()
      await settled
      expect(await exists('bytes')).toBe(false)
      expect(await exists('assets')).toBe(false)
      expect(writes).toEqual([])
    })
  })
})
