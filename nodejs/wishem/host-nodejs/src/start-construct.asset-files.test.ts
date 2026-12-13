import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { assetFilesInputs, storeInputs } from '@thrashplay/wishem-core'
import type { Component, Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { ASSET_FILES_ID, PRODUCT_ASSET_FILES_ID } from './index.js'
import type { AssetWrite } from './model-folder-storage.js'
import { startConstruct } from './start-construct.js'
import type { Construct, ConstructOptions } from './start-construct.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const LIMIT_MS = 5000

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const asset = (id: string, hash: string) => ({ id, enabled: true, components: [image(id, hash)] })
const mapEntry = (id: string, assetPath: string) => ({
  path: assetPath,
  asset: id,
  component: cid(id, CT_IMG),
  field: FLD_BYTES,
})

describe('startConstruct publishes the paths of the asset files', () => {
  let base: string
  let product: string
  let lines: string[]
  let construct: Construct | undefined
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let writes: { store: string; write: AssetWrite }[]
  let idles: string[]
  let waiters: (() => void)[]

  const notify = () => {
    waiters.splice(0).forEach((waiter) => {
      waiter()
    })
  }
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
  const writesOf = (store: string) => writes.filter((item) => item.store === store).map((item) => item.write)
  const firstWrite = (store = 'product') => until(() => writesOf(store).length > 0, `first write job of ${store}`)
  const written = (file: string, store = 'product') =>
    until(() => writesOf(store).some((write) => write.written.includes(file)), `write of ${file}`)
  /**
   * Resolves when the storage subsystem is idle after the call.
   */
  const idleAfter =
    (action: () => Promise<unknown>, store = 'product') =>
    async () => {
      const count = idles.filter((item) => item === store).length
      await action()
      await until(() => idles.filter((item) => item === store).length > count, `idle storage of ${store}`)
    }

  const put = async (folder: string, name: string, data: Uint8Array | string) => {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true })
    await writeFile(path.join(folder, name), data)
  }
  const makeModel = async (folder: string, assets: [string, string][], map?: unknown[]) => {
    await put(folder, `definitions/${CT_IMG}.json`, JSON.stringify(imageType))
    await put(folder, 'state.json', JSON.stringify({ entities: [], assets: assets.map(([id, h]) => asset(id, h)) }))
    if (map !== undefined) {
      await put(folder, 'asset-files.json', `${JSON.stringify({ files: map }, null, 2)}\n`)
    }
  }

  const start = async (options: Partial<ConstructOptions> = {}) => {
    writes = []
    idles = []
    lines = []
    construct = await startConstruct({
      folder: base,
      product,
      port: 0,
      log: (line) => {
        lines.push(line)
        notify()
      },
      onAssetWrite: (store, write) => {
        writes.push({ store, write })
        notify()
      },
      onStorageIdle: (store) => {
        idles.push(store)
        notify()
      },
      ...options,
    })
    return construct
  }
  const sender = (target: Construct) => target.hub.attach({ id: 'sender', kind: 'input' })
  const part = (target: Construct, id: string = PRODUCT_ASSET_FILES_ID) => target.hub.read()[id]
  const recorded = (target: Construct) => target.hub.record().map(({ type, source }) => [type, source])
  const sets = (target: Construct) => target.hub.record().filter(({ type }) => type.endsWith('asset-files/set'))
  const putBytes = async (target: Construct, data: Uint8Array, name?: string, store = 'product') => {
    const result = await target.bytes[store].put(data, name === undefined ? {} : { name })
    expect(result.ok).toBe(true)
  }
  /**
   * Starts a product with no asset, and adds the asset `A1` with the file `assets/gold-ring.png`.
   */
  const startAndAdd = async () => {
    await makeModel(product, [])
    const started = await start()
    await firstWrite()
    await putBytes(started, RING, 'Gold Ring')
    const port = sender(started)
    const added = await port.submit(storeInputs('product').addAsset(asset(A1, RING_HASH)))
    expect(added.ok).toBe(true)
    await written('assets/gold-ring.png')
    return { started, port, addedAt: added.ok ? added.seq : 0 }
  }

  beforeEach(async () => {
    sockets = []
    links = []
    waiters = []
    construct = undefined
    base = await mkdtemp(path.join(tmpdir(), 'wishem-paths-base-'))
    product = await mkdtemp(path.join(tmpdir(), 'wishem-paths-product-'))
    await makeModel(base, [])
  })

  afterEach(async () => {
    links.forEach((link) => {
      link.close()
    })
    sockets.forEach((socket) => {
      socket.terminate()
    })
    await construct?.close()
    await rm(base, { recursive: true, force: true })
    await rm(product, { recursive: true, force: true })
  })

  describe('the order and the first part', () => {
    it('puts each part of the asset files directly after its store', async () => {
      await makeModel(product, [])

      const started = await start()

      expect(Object.keys(started.hub.read())).toEqual([
        'bytes',
        'store',
        'asset-files',
        'product-bytes',
        'product',
        'product-asset-files',
      ])
    })

    it('has no part of the product with no product', async () => {
      const started = await start({ product: undefined })

      expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files'])
      expect(part(started, ASSET_FILES_ID)).toEqual({})
    })

    it.each([
      ['a map', 'assets/iron-ring.png', [mapEntry(A1, 'assets/iron-ring.png')], true],
      ['no map', 'assets/found.png', undefined, true],
      ['a map and a missing file', 'assets/iron-ring.png', [mapEntry(A1, 'assets/iron-ring.png')], false],
    ])('holds the path of %s, and records no input', async (_case, file, map, exists) => {
      await makeModel(product, [[A1, RING_HASH]], map)
      await put(product, exists ? file : `.wishem/blobs/${RING_HASH}`, RING)

      const started = await start()
      const socket = new WebSocket(started.linkUrl)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [
        { id: 'page', kind: 'output' },
      ])
      links.push(link)

      expect(link.ports.page.read()[PRODUCT_ASSET_FILES_ID]).toEqual({ [A1]: [file] })
      await firstWrite()
      expect(started.hub.record()).toEqual([])
      expect(part(started)).toEqual({ [A1]: [file] })
    })

    it('holds the new path after a rename of the file and the map while no construct ran', async () => {
      const { started } = await startAndAdd()
      expect(part(started)).toEqual({ [A1]: ['assets/gold-ring.png'] })
      await started.close()

      await rename(path.join(product, 'assets/gold-ring.png'), path.join(product, 'assets/bridge.png'))
      const mapFile = path.join(product, 'asset-files.json')
      const map = await readFile(mapFile, 'utf8')
      await writeFile(mapFile, map.replace('assets/gold-ring.png', 'assets/bridge.png'))
      const again = await start()

      expect(part(again)).toEqual({ [A1]: ['assets/bridge.png'] })
      await firstWrite()
      expect(again.hub.record()).toEqual([])
      expect(lines.filter((line) => /changed while no construct ran|does not exist/.test(line))).toEqual([])
    })
  })

  describe('the part follows the map', () => {
    it('gets one set after the input of a new asset, with the name of put', async () => {
      const { started } = await startAndAdd()

      expect(recorded(started)).toEqual([
        ['product-bytes/add', 'product-files'],
        ['product/add-asset', 'sender'],
        ['product-asset-files/set', 'product-files'],
      ])
      expect(part(started)).toEqual({ [A1]: ['assets/gold-ring.png'] })
      const state = await readFile(path.join(product, 'state.json'), 'utf8')
      expect(state).toContain(A1)
    })

    it('keeps the path of each of two equal files for a new version of one', async () => {
      await makeModel(
        product,
        [
          [A1, RING_HASH],
          [A2, RING_HASH],
        ],
        [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring-2.png')],
      )
      await put(product, 'assets/ring.png', RING)
      await put(product, 'assets/ring-2.png', RING)
      const started = await start()
      await firstWrite()
      expect(part(started)).toEqual({ [A1]: ['assets/ring.png'], [A2]: ['assets/ring-2.png'] })

      await putBytes(started, RING2)
      await sender(started).submit(
        storeInputs('product').setField({ component: cid(A2, CT_IMG), field: FLD_BYTES, value: RING2_HASH }),
      )
      await written('assets/ring-2.png')

      expect(part(started)).toEqual({ [A1]: ['assets/ring.png'], [A2]: ['assets/ring-2.png'] })
    })

    it('lists two paths for one asset with the same hash in two fields', async () => {
      const CT_PAIR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
      const FLD_TWO = 'fld_4d5e6f7a-8b9c-4d0e-9f2a-3b4c5d6e7f80'
      const pairType = {
        id: CT_PAIR,
        label: 'Pair',
        fields: [
          { id: FLD_BYTES, label: 'one', type: 'bytes', accept: ['image/*'] },
          { id: FLD_TWO, label: 'two', type: 'bytes', accept: ['image/*'] },
        ],
      }
      await put(product, `definitions/${CT_PAIR}.json`, JSON.stringify(pairType))
      await put(
        product,
        'state.json',
        JSON.stringify({
          entities: [],
          assets: [
            {
              id: A1,
              enabled: true,
              components: [comp(A1, CT_PAIR, { [FLD_BYTES]: RING_HASH, [FLD_TWO]: RING_HASH })],
            },
          ],
        }),
      )
      await put(product, 'assets/ring.png', RING)
      const started = await start()
      await firstWrite()
      await until(() => (part(started) as Record<string, unknown>)[A1] !== undefined, 'the paths of the asset')

      const paths = (part(started) as Record<string, string[]>)[A1]
      expect(paths).toHaveLength(2)
      expect(paths[0]).toBe('assets/ring.png')
      expect(new Set(paths).size).toBe(2)
    })

    it('gets no set for a new version that keeps the name', async () => {
      await makeModel(product, [[A1, RING_HASH]])
      await put(product, 'assets/iron-ring.png', RING)
      const started = await start()
      await firstWrite()

      await putBytes(started, RING2)
      await sender(started).submit(
        storeInputs('product').setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: RING2_HASH }),
      )
      await written('assets/iron-ring.png')

      expect(recorded(started)).toEqual([
        ['product-bytes/add', 'product-files'],
        ['product/set-field', 'sender'],
      ])
      expect(part(started)).toEqual({ [A1]: ['assets/iron-ring.png'] })
    })

    it('has no key for a removed asset', async () => {
      const { started, port } = await startAndAdd()

      await port.submit(storeInputs('product').removeAsset(A1))
      await until(() => writesOf('product').some((write) => write.removed.length > 0), 'removal of the file')

      expect(part(started)).toEqual({})
      expect(sets(started)).toHaveLength(2)
    })

    it('gets no set after a rewind to before the asset', async () => {
      const { started, port, addedAt } = await startAndAdd()
      expect(part(started)).toEqual({ [A1]: ['assets/gold-ring.png'] })

      await idleAfter(async () => {
        expect((await port.submit(hubInputs.rewind(addedAt - 1))).ok).toBe(true)
      })()

      expect(part(started)).toEqual({})
      expect(started.hub.record().at(-1)?.type).toBe('hub/rewind')
    })

    it('gets the set again after a rewind to between the input and its set', async () => {
      const { started, port, addedAt } = await startAndAdd()

      await idleAfter(async () => {
        expect((await port.submit(hubInputs.rewind(addedAt))).ok).toBe(true)
      })()

      expect(recorded(started).slice(-2)).toEqual([
        ['hub/rewind', 'sender'],
        ['product-asset-files/set', 'product-files'],
      ])
      expect(part(started)).toEqual({ [A1]: ['assets/gold-ring.png'] })
    })

    it('gets no set from a write job that holds, and gets it from the next job', async () => {
      await makeModel(product, [])
      const started = await start()
      await firstWrite()
      await putBytes(started, RING, 'Gold Ring')
      // A folder in the place of the map stops the write of the map.
      await mkdir(path.join(product, 'asset-files.json'))

      await idleAfter(() => sender(started).submit(storeInputs('product').addAsset(asset(A1, RING_HASH))))()

      expect(lines.some((line) => line.includes('asset-files.json'))).toBe(true)
      expect(part(started)).toEqual({})
      expect(sets(started)).toEqual([])

      await rm(path.join(product, 'asset-files.json'), { recursive: true })
      await idleAfter(() => putBytes(started, RING2))()

      expect(part(started)).toEqual({ [A1]: ['assets/gold-ring.png'] })
      expect(sets(started)).toHaveLength(1)
    })

    it('publishes the paths of the workbench model with the source files', async () => {
      const started = await start({ product: undefined })
      await firstWrite('store')
      await putBytes(started, RING, 'Gold Ring', 'store')

      await sender(started).submit(storeInputs().addAsset(asset(A1, RING_HASH)))
      await written('assets/gold-ring.png', 'store')

      expect(recorded(started).at(-1)).toEqual(['asset-files/set', 'files'])
      expect(part(started, ASSET_FILES_ID)).toEqual({ [A1]: ['assets/gold-ring.png'] })
      expect((started.hub.read().store as Model).assets).toHaveLength(1)
    })
  })

  describe('a file name that a part refuses', () => {
    // The start reads no name that starts with `.`, so the value of the dot file gets a new file.
    const cases = [
      ['my\\ring.png', {}],
      ['\\ring.png', {}],
      ['.ring.png', { [A1]: ['assets/image-5f0e1d2c.png'] }],
    ] as const
    const startWith = async (name: string, assets: [string, string][]) => {
      await makeModel(product, assets)
      await put(product, `assets/${name}`, RING)
      await put(product, `.wishem/blobs/${RING_HASH}`, RING)
      const started = await start()
      await firstWrite()
      return started
    }

    it.each(cases)('starts with %s and publishes each other path', async (name, first) => {
      await put(product, 'assets/second.png', RING2)

      const started = await startWith(name, [
        [A1, RING_HASH],
        [A2, RING2_HASH],
      ])

      expect(part(started)).toEqual({ ...first, [A2]: ['assets/second.png'] })
      expect(started.hub.record()).toEqual([])
    })

    it.each(cases)('publishes the path of a new asset in a session with %s', async (name, first) => {
      const started = await startWith(name, [[A1, RING_HASH]])
      await putBytes(started, RING2, 'Gold Ring')

      await sender(started).submit(storeInputs('product').addAsset(asset(A2, RING2_HASH)))
      await written('assets/gold-ring.png')

      expect(part(started)).toEqual({ ...first, [A2]: ['assets/gold-ring.png'] })
      expect(sets(started)).toHaveLength(1)
      expect(lines.filter((line) => line.includes('are not published'))).toEqual([])
    })
  })

  describe('the first part and a different file', () => {
    it('does not name the file that has the default name of the asset', async () => {
      await makeModel(product, [[A1, RING_HASH]])
      await put(product, `.wishem/blobs/${RING_HASH}`, RING)
      await put(product, 'assets/image-5f0e1d2c.png', RING2)

      const started = await start()

      expect(part(started)).toEqual({ [A1]: ['assets/image-5f0e1d2c-2.png'] })
      await firstWrite()
      expect(started.hub.record()).toEqual([])
    })
  })

  describe('the link', () => {
    it.each([ASSET_FILES_ID, PRODUCT_ASSET_FILES_ID])('refuses %s/set from a client', async (id) => {
      await makeModel(product, [])
      const started = await start()
      await firstWrite()
      const socket = new WebSocket(started.linkUrl)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [
        { id: 'page-input', kind: 'input' },
      ])
      links.push(link)

      const result = await link.ports['page-input'].submit(assetFilesInputs(id).set({ [A1]: ['assets/a.png'] }))

      expect(result).toMatchObject({ ok: false, reason: 'not-permitted' })
      expect(started.hub.record()).toEqual([])
      expect(part(started, id)).toEqual({})
    })
  })
})
