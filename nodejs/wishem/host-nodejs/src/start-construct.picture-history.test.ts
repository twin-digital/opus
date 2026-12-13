import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Component, Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Input } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contentHash } from './content-hash.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import type { PictureHistoryFile } from './picture-history.js'
import { startConstruct } from './start-construct.js'
import type { Construct } from './start-construct.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const FILE = '.wishem/picture-history.json'
const PICTURE = 'assets/hero.png'
const KEY = `${A1}/${cid(A1, CT_IMG)}/${FLD_BYTES}`
// A third picture: the PNG of `RING` with one more byte.
const RING3 = new Uint8Array([...RING, 0])
const RING3_HASH = contentHash(RING3)
const LIMIT_MS = 5000
const TEST_MS = 60_000

const ringEntry = { mediaType: 'image/png', size: RING.length, width: 2, height: 2 }
const ring2Entry = { mediaType: 'image/png', size: RING2.length, width: 3, height: 1 }

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const heroState = (hash: string) => ({
  entities: [],
  assets: [{ id: A1, enabled: true, components: [image(A1, hash)] }],
})

/**
 * Rejects when `promise` does not settle before the limit.
 */
const within = <T>(promise: Promise<T>, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(reject, LIMIT_MS, new Error(`no ${what}`))
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

let folders: string[]
const temporaryFolder = async (name: string) => {
  const folder = await mkdtemp(path.join(tmpdir(), `wishem-history-${name}-`))
  folders.push(folder)
  return folder
}

/**
 * Writes a model folder with the asset `A1`, its asset file, and the map.
 */
const writeHero = async (folder: string) => {
  await mkdir(path.join(folder, 'definitions'))
  await mkdir(path.join(folder, 'assets'))
  await writeFile(path.join(folder, 'definitions', `${CT_IMG}.json`), JSON.stringify(imageType))
  await writeFile(path.join(folder, 'state.json'), JSON.stringify(heroState(RING_HASH)))
  await writeFile(path.join(folder, PICTURE), RING)
  await writeFile(
    path.join(folder, 'asset-files.json'),
    JSON.stringify({ files: [{ path: PICTURE, asset: A1, component: cid(A1, CT_IMG), field: FLD_BYTES }] }),
  )
}

beforeEach(() => {
  folders = []
})

afterEach(async () => {
  await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })))
})

describe('the picture history of a construct', { timeout: TEST_MS }, () => {
  let base: string
  let product: string
  let construct: Construct | undefined
  let writes: AssetWrite[]
  let waiters: (() => void)[]

  const notify = () => {
    waiters.splice(0).forEach((waiter) => {
      waiter()
    })
  }
  const until = (done: () => boolean, what: string) =>
    within(
      new Promise<void>((resolve) => {
        const check = () => {
          if (done()) {
            resolve()
          } else {
            waiters.push(check)
          }
        }
        check()
      }),
      what,
    )

  const p = (name: string) => path.join(product, name)
  /**
   * The bytes of a new picture, saved as an editor does.
   */
  const save = async (data: Uint8Array) => {
    await writeFile(p('assets/.hero.part'), data)
    await rename(p('assets/.hero.part'), p(PICTURE))
  }

  const start = async () => {
    writes = []
    waiters = []
    const started = await within(
      startConstruct({
        folder: base,
        product,
        port: 0,
        log: () => undefined,
        onAssetScan: notify,
        onAssetWrite: (store, write) => {
          if (store === 'product') {
            writes.push(write)
          }
          notify()
        },
      }),
      'start',
    )
    construct = started
    await until(() => writes.length > 0, 'first write job')
    return started
  }
  const stop = async () => {
    await within(construct?.close() ?? Promise.resolve(), 'stop')
    construct = undefined
  }

  const hashNow = (started: Construct) =>
    (started.hub.read().product as Model).assets[0]?.components[0]?.fields[FLD_BYTES]
  const bytesOfFile = async () => new Uint8Array(await readFile(p(PICTURE)))
  const listOnDisk = async () =>
    (JSON.parse(await readFile(p(FILE), 'utf8')) as PictureHistoryFile).values[KEY].map((entry) => entry.hash)
  const versions = (started: Construct) =>
    within(started.bytes.product.versions(A1, cid(A1, CT_IMG), FLD_BYTES), 'versions')
  const adds = (started: Construct, hash: string) =>
    started.hub
      .record()
      .filter((input) => input.type === 'product-bytes/add' && (input.payload as { hash: string }).hash === hash)
  const statusOf = async (started: Construct, hash: string) => {
    const response = await fetch(`${started.url}/bytes/${hash}`, { signal: AbortSignal.timeout(LIMIT_MS) })
    await response.arrayBuffer()
    return response.status
  }

  const page = (started: Construct) => started.hub.attach({ id: 'page', kind: 'input' })
  /**
   * Submits an input, and waits until the asset file holds `data`.
   */
  const send = async (port: ReturnType<typeof page>, input: Input, data: Uint8Array) => {
    const done = writes.length
    expect(await within(port.submit(input), 'result of the input')).toMatchObject({ ok: true })
    await until(() => writes.slice(done).some((write) => write.written.includes(PICTURE)), 'write of the picture')
    expect(await bytesOfFile()).toEqual(data)
  }
  const setHero = (hash: string) =>
    storeInputs('product').setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: hash })

  /**
   * A first session that changes the picture from `RING` to `RING2`, and stops.
   */
  const firstSession = async () => {
    const started = await start()
    const port = page(started)
    await within(started.bytes.product.put(RING2), 'put')
    await send(port, setHero(RING2_HASH), RING2)
    await stop()
  }

  beforeEach(async () => {
    construct = undefined
    base = await temporaryFolder('base')
    product = await temporaryFolder('product')
    await mkdir(path.join(base, 'definitions'))
    await writeFile(path.join(base, 'state.json'), JSON.stringify({ entities: [] }))
    await writeHero(product)
  })

  afterEach(async () => {
    await construct?.close()
  })

  describe('Each storage subsystem with a byte index keeps a picture history', () => {
    it('writes the file of the product model folder', async () => {
      await start()
      await stop()

      expect(await listOnDisk()).toEqual([RING_HASH])
      expect(existsSync(path.join(base, FILE))).toBe(false)
    })

    it('records a change from the page and a hand edit, and at the next start an edit made while stopped', async () => {
      const started = await start()
      await save(RING2)
      await until(() => hashNow(started) === RING2_HASH, 'scan of the saved picture')
      await stop()
      expect(await listOnDisk()).toEqual([RING2_HASH, RING_HASH])

      await save(RING3)
      const again = await start()
      await until(() => hashNow(again) === RING3_HASH, 'scan of the picture saved while stopped')
      await stop()

      expect(await listOnDisk()).toEqual([RING3_HASH, RING2_HASH, RING_HASH])
    })
  })

  describe('Construct.bytes gives the versions of a value', () => {
    it('gives the two versions, newest first, with their entries', async () => {
      const started = await start()
      await within(started.bytes.product.put(RING2), 'put')
      await send(page(started), setHero(RING2_HASH), RING2)

      const found = await versions(started)

      expect(found).toEqual([
        { hash: RING2_HASH, at: expect.any(String), current: true, entry: ring2Entry },
        { hash: RING_HASH, at: expect.any(String), current: false, entry: ringEntry },
      ])
      expect(Date.parse(found[0].at)).toBeGreaterThanOrEqual(Date.parse(found[1].at))
    })

    it('gives an empty list for a value with no list, in each store', async () => {
      const started = await start()

      expect(await within(started.bytes.product.versions(A1, cid(A1, CT_IMG), 'fld_none'), 'versions')).toEqual([])
      expect(await within(started.bytes.store.versions(A1, cid(A1, CT_IMG), FLD_BYTES), 'versions')).toEqual([])
    })
  })

  describe('A read of the versions adds the entries of the byte index', () => {
    it('restores an earlier version after a restart, and a rewind gives back the later one', async () => {
      await firstSession()
      const started = await start()
      expect(hashNow(started)).toBe(RING2_HASH)
      expect(started.hub.read()['product-bytes']).toEqual({ [RING2_HASH]: ring2Entry })
      expect(await statusOf(started, RING_HASH)).toBe(404)

      expect(await versions(started)).toEqual([
        { hash: RING2_HASH, at: expect.any(String), current: true, entry: ring2Entry },
        { hash: RING_HASH, at: expect.any(String), current: false, entry: ringEntry },
      ])
      expect(adds(started, RING_HASH).map((input) => input.source)).toEqual(['product-files'])
      expect(await statusOf(started, RING_HASH)).toBe(200)

      const port = page(started)
      const before = started.hub.seq
      await send(port, setHero(RING_HASH), RING)
      expect((await versions(started)).map(({ hash, current }) => [hash, current])).toEqual([
        [RING_HASH, true],
        [RING2_HASH, false],
      ])

      await send(port, hubInputs.rewind(before), RING2)
      expect((await versions(started)).map(({ hash, current }) => [hash, current])).toEqual([
        [RING2_HASH, true],
        [RING_HASH, false],
      ])
    })

    it('adds one entry for two reads at the same time', async () => {
      await firstSession()
      const started = await start()

      await Promise.all([versions(started), versions(started)])
      await versions(started)

      expect(adds(started, RING_HASH)).toHaveLength(1)
    })

    it('gives missing for bytes that the hidden store does not hold, and adds no entry', async () => {
      await firstSession()
      await rm(p(`.wishem/blobs/${RING_HASH}`))
      const started = await start()

      expect((await versions(started))[1]).toEqual({
        hash: RING_HASH,
        at: expect.any(String),
        current: false,
        missing: true,
      })
      expect(adds(started, RING_HASH)).toEqual([])
      expect(await statusOf(started, RING_HASH)).toBe(404)
    })

    it('gives missing for bytes that a person removed after the entry was added', async () => {
      await firstSession()
      const started = await start()
      expect((await versions(started))[1]).toHaveProperty('entry')

      await rm(p(`.wishem/blobs/${RING_HASH}`))

      expect((await versions(started))[1]).toEqual({
        hash: RING_HASH,
        at: expect.any(String),
        current: false,
        missing: true,
      })
    })

    it('gives missing for a version whose entry the hub refuses', async () => {
      await firstSession()
      const started = await start()
      started.hub.stop()

      expect((await versions(started))[1]).toEqual({
        hash: RING_HASH,
        at: expect.any(String),
        current: false,
        missing: true,
      })
    })
  })
})

describe('a storage subsystem with no byte index', { timeout: TEST_MS }, () => {
  let storage: ModelFolderStorage | undefined

  afterEach(async () => {
    await storage?.close()
  })

  it('writes no picture history', async () => {
    const folder = await temporaryFolder('plain')
    await writeHero(folder)
    const checked = validateModel({ definitions: [imageType], ...heroState(RING_HASH) })
    if (!checked.ok) {
      throw new Error('the fixture is not correct')
    }
    const hub = createHub({ subsystems: [createStore({ model: checked.model })] })
    storage = attachModelFolderStorage({ folder, hub, first: checked.model, log: () => undefined })
    hub.start()
    const port = hub.attach({ id: 'page', kind: 'input' })

    const result = await within(
      port.submit(storeInputs().setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: RING2_HASH })),
      'result of the input',
    )
    await within(storage.close(), 'close')
    hub.stop()

    expect(result).toMatchObject({ ok: true })
    expect(existsSync(path.join(folder, FILE))).toBe(false)
  })
})
