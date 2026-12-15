import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ModelError, storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Component, Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import type { AssetScan, AssetWrite } from './model-folder-storage.js'
import { startConstruct } from './start-construct.js'
import type { Construct, ConstructOptions } from './start-construct.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const CT_TXT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const FLD_TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const A3 = 'a_7b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e'
const BAD_HASH = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const LIMIT_MS = 4000

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const CT_STEP = 'ct_4b5c6d7e-8f90-4a1b-8c2d-3e4f5a6b7c8d'
const FLD_IMAGES = 'fld_2b3c4d5e-6f70-4a81-9d0e-1f2a3b4c5d6e'
const stepType = { id: CT_STEP, label: 'Step', fields: [{ id: FLD_IMAGES, label: 'images', type: 'image-list' }] }
const H4 = 'sha256-0000000000000000000000000000000000000000000000000000000000000004'
const textType = { id: CT_TXT, label: 'Title', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] }
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const asset = (id: string, hash: string) => ({ id, enabled: true, components: [image(id, hash)] })
const mapEntry = (id: string, assetPath: string) => ({
  path: assetPath,
  asset: id,
  component: cid(id, CT_IMG),
  field: FLD_BYTES,
})

describe('startConstruct gives each store a byte index', () => {
  let base: string
  let product: string
  let lines: string[]
  let construct: Construct | undefined
  let sockets: WebSocket[]
  let links: RemoteLink[]
  const scans: { store: string; scan: AssetScan }[] = []
  const writes: { store: string; write: AssetWrite }[] = []
  let waiters: (() => void)[] = []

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
  const scansOf = (store: string) => scans.filter((item) => item.store === store).map((item) => item.scan)
  const writesOf = (store: string) => writes.filter((item) => item.store === store).map((item) => item.write)
  const writeAfter = async (count: number, store = 'product') => {
    await until(() => writesOf(store).length > count, `end of a write job of ${store}`)
    return writesOf(store)[count]
  }
  const scanAfter = async (count: number, store = 'product') => {
    await until(() => scansOf(store).length > count, `end of a scan of ${store}`)
    return scansOf(store)[count]
  }

  const p = (name: string) => path.join(product, name)
  const put = async (name: string, data: Uint8Array | string) => {
    await mkdir(path.dirname(p(name)), { recursive: true })
    await writeFile(p(name), data)
  }
  const saveInOneStep = async (name: string, data: Uint8Array) => {
    const temporary = p(`${path.dirname(name)}/.${path.basename(name)}.part`)
    await writeFile(temporary, data)
    await rename(temporary, p(name))
  }
  const blob = (data: Uint8Array, as = contentHash(data)) => put(`.wishem/blobs/${as}`, data)

  /**
   * Writes the product folder: the definitions, `state.json`, and the map when given.
   */
  const makeProduct = async (assets: [string, string][], map?: unknown[]) => {
    await put(`definitions/${CT_IMG}.json`, JSON.stringify(imageType))
    await put(
      'state.json',
      JSON.stringify({ entities: [], assets: assets.map(([id, hash]) => asset(id, hash)) }, null, 2),
    )
    if (map !== undefined) {
      await put('asset-files.json', `${JSON.stringify({ files: map }, null, 2)}\n`)
    }
  }

  const start = async (options: Partial<ConstructOptions> = {}) => {
    construct = await startConstruct({
      folder: base,
      product,
      port: 0,
      log: (line) => {
        lines.push(line)
        notify()
      },
      onAssetScan: (store, scan) => {
        scans.push({ store, scan })
        notify()
      },
      onAssetWrite: (store, write) => {
        writes.push({ store, write })
        notify()
      },
      ...options,
    })
    return construct
  }
  const productPart = (started: Construct) => started.hub.read().product as Model
  const hashOf = (model: Model, id: string) => {
    const found = model.assets.find((item) => item.id === id)
    return found?.components[0]?.fields[FLD_BYTES]
  }
  const open = async (target: Construct, id: string) => {
    const socket = new WebSocket(target.linkUrl)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'output' }])
    links.push(link)
    return link
  }
  const expectModelError = async (action: Promise<unknown>) => {
    const error = await action.then(
      () => undefined,
      (caught: unknown) => caught,
    )
    expect(error).toBeInstanceOf(ModelError)
    return (error as ModelError).problems
  }

  beforeEach(async () => {
    lines = []
    sockets = []
    links = []
    scans.length = 0
    writes.length = 0
    waiters = []
    construct = undefined
    base = await mkdtemp(path.join(tmpdir(), 'wishem-bytes-base-'))
    product = await mkdtemp(path.join(tmpdir(), 'wishem-bytes-product-'))
    await mkdir(path.join(base, 'definitions'))
    await writeFile(path.join(base, 'definitions', `${CT_TXT}.json`), JSON.stringify(textType))
    await writeFile(
      path.join(base, 'state.json'),
      JSON.stringify({ entities: [{ id: E1, enabled: true, components: [comp(E1, CT_TXT, { [FLD_TITLE]: 'Hi' })] }] }),
    )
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

  describe('the order of the parts', () => {
    it('puts each byte index directly before its store, and gives the entry of a hash with a file', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)

      const started = await start()
      const link = await open(started, 'page-a')

      expect(Object.keys(started.hub.read())).toEqual([
        'bytes',
        'store',
        'asset-files',
        'product-bytes',
        'product',
        'product-asset-files',
      ])
      expect(Object.keys(link.ports['page-a'].read())).toEqual([
        'bytes',
        'store',
        'asset-files',
        'product-bytes',
        'product',
        'product-asset-files',
      ])
      expect(started.hub.read().bytes).toEqual({})
      expect(started.hub.read()['product-bytes']).toEqual({ [RING_HASH]: describeBytes(RING) })
    })

    it('gives an empty byte index to a construct with no product', async () => {
      const started = await start({ product: undefined })

      expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files'])
      expect(started.hub.read().bytes).toEqual({})
    })

    it('puts the other subsystems after the stores', async () => {
      await makeProduct([])
      const extra = { id: 'extra', inputs: [], initial: 0, apply: (part: number) => part }

      const started = await start({ subsystems: [extra] })

      expect(Object.keys(started.hub.read())).toEqual([
        'bytes',
        'store',
        'asset-files',
        'product-bytes',
        'product',
        'product-asset-files',
        'extra',
      ])
    })

    it('writes no assets folder, no map, and no hidden store for a model with no bytes value', async () => {
      await makeProduct([])
      const started = await start()
      await writeAfter(0, 'store')
      const count = writesOf('store').length

      const sender = started.hub.attach({ id: 'sender', kind: 'input' })
      await sender.submit(storeInputs().setField({ component: cid(E1, CT_TXT), field: FLD_TITLE, value: 'Bye' }))
      await writeAfter(count, 'store')
      await writeAfter(0, 'product')

      expect(await readdir(base)).toEqual(['definitions', 'state.json'])
      expect((await readdir(product)).sort()).toEqual(['definitions', 'state.json'])
    })
  })

  describe('the byte index holds only the hashes of the first model', () => {
    it('does not give an earlier version in the hidden store to the part, and the store refuses it', async () => {
      await makeProduct([[A1, RING2_HASH]])
      await put('assets/ring.png', RING2)
      await blob(RING)
      await blob(RING2)

      const started = await start()
      const sender = started.hub.attach({ id: 'sender', kind: 'input' })
      const result = await sender.submit(
        storeInputs('product').setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: RING_HASH }),
      )

      expect(started.hub.read()['product-bytes']).toEqual({ [RING2_HASH]: describeBytes(RING2) })
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
      expect(JSON.stringify(result)).toContain('has no bytes with that hash')
    })

    it('gives no line and no entry for a file of the hidden store that no value names', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      await blob(RING2, BAD_HASH)

      const started = await start()
      await scanAfter(0)

      expect(Object.keys(started.hub.read()['product-bytes'] as ByteIndexPart)).toEqual([RING_HASH])
      expect(lines.filter((line) => line.includes(BAD_HASH))).toEqual([])
    })

    it('rewinds to an earlier hash of the session and writes its file', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      const started = await start()
      await writeAfter(0)
      const sender = started.hub.attach({ id: 'sender', kind: 'input' })

      const scanned = scansOf('product').length
      const written = writesOf('product').length
      await saveInOneStep('assets/ring.png', RING2)
      await scanAfter(scanned)
      await writeAfter(written)
      expect(hashOf(productPart(started), A1)).toBe(RING2_HASH)

      const before = writesOf('product').length
      const result = await sender.submit(hubInputs.rewind(0))
      await writeAfter(before)

      expect(result.ok).toBe(true)
      expect(hashOf(productPart(started), A1)).toBe(RING_HASH)
      expect(started.hub.read()['product-bytes']).toEqual({ [RING_HASH]: describeBytes(RING) })
      expect(new Uint8Array(await readFile(p('assets/ring.png')))).toEqual(RING)
    })
  })

  describe('a start with a hash that has no bytes fails', () => {
    it('rejects with a problem that names the absolute path of state.json', async () => {
      await makeProduct([[A1, RING_HASH]])

      const problems = await expectModelError(start())

      expect(problems).toEqual([
        {
          severity: 'error',
          message:
            `Asset ${A1} has the value "${RING_HASH}" in the component ${cid(A1, CT_IMG)} ` +
            'for the field "bytes" of "Image", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash',
          path: ['assets', 0, 'components', 0, 'fields', FLD_BYTES],
          source: path.resolve(product, 'state.json'),
        },
      ])
    })

    it('rejects when the bytes of the hidden store do not agree with their hash', async () => {
      await makeProduct([[A1, RING_HASH]])
      await blob(RING2, RING_HASH)

      const problems = await expectModelError(start())

      expect(problems).toHaveLength(1)
      expect(problems[0].message).toContain(RING_HASH)
    })

    it('rejects a missing asset file with no hidden store, with the source asset-files.json', async () => {
      await makeProduct([[A1, RING_HASH]], [mapEntry(A1, 'assets/ring.png')])

      const problems = await expectModelError(start())

      expect(problems).toEqual([
        {
          severity: 'error',
          message:
            `The asset file "assets/ring.png" of the asset ${A1}, the component ${cid(A1, CT_IMG)}, ` +
            `and the field "bytes" of "Image" does not exist, and no file of the hidden store holds bytes with the hash "${RING_HASH}"`,
          path: ['files', 0],
          source: path.resolve(product, 'asset-files.json'),
        },
      ])
    })
  })

  describe('an item image of an image-list value', () => {
    const makeList = async (hashes: string[]) => {
      await put(`definitions/${CT_STEP}.json`, JSON.stringify(stepType))
      const components = [comp(E1, CT_STEP, { [FLD_IMAGES]: hashes.map((image) => ({ image, notes: {} })) })]
      await put('state.json', JSON.stringify({ entities: [{ id: E1, enabled: true, components }], assets: [] }))
    }

    it('starts with the warning for an item image with no bytes, and holds the entry of the others', async () => {
      await makeList([RING_HASH, H4])
      await blob(RING)

      const started = await start()

      expect(started.hub.read()['product-bytes']).toEqual({ [RING_HASH]: describeBytes(RING) })
      const warnings = lines.filter((line) => line.includes(H4))
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain(`wishem: warning in ${path.resolve(product, 'state.json')}`)
      expect(warnings[0]).toContain(`Entity ${E1} has the image "${H4}" at the index 1`)
      expect(warnings[0]).toContain('the field "images" of "Step"')
      expect(await readdir(product)).not.toContain('assets')
    })

    it('names the absolute path of state.json of the model folder in the warning for an item image with no bytes', async () => {
      await writeFile(path.join(base, 'state.json'), JSON.stringify({ entities: [], assets: [] }))
      await mkdir(path.join(base, 'definitions'), { recursive: true })
      await writeFile(path.join(base, 'definitions', `${CT_STEP}.json`), JSON.stringify(stepType))
      const components = [comp(E1, CT_STEP, { [FLD_IMAGES]: [{ image: H4, notes: {} }] })]
      await writeFile(
        path.join(base, 'state.json'),
        JSON.stringify({ entities: [{ id: E1, enabled: true, components }], assets: [] }),
      )

      await start({ product: undefined })

      const warnings = lines.filter((line) => line.includes(H4))
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain(`wishem: warning in ${path.resolve(base, 'state.json')}:`)
    })
  })

  describe('the byte files at the start', () => {
    /**
     * Writes the model folder with an item image `RING2` and an entity value `RING`.
     */
    const makeBase = async (value: string | undefined, images: string[]) => {
      const dir = (name: string) => path.join(base, name)
      await writeFile(dir(`definitions/${CT_IMG}.json`), JSON.stringify(imageType))
      await writeFile(dir(`definitions/${CT_STEP}.json`), JSON.stringify(stepType))
      const components = [
        comp(E1, CT_STEP, { [FLD_IMAGES]: images.map((hash) => ({ image: hash, notes: {} })) }),
        ...(value === undefined ? [] : [image(E1, value)]),
      ]
      await writeFile(dir('state.json'), JSON.stringify({ entities: [{ id: E1, enabled: true, components }] }))
    }
    const putBase = async (name: string, data: Uint8Array) => {
      await mkdir(path.dirname(path.join(base, name)), { recursive: true })
      await writeFile(path.join(base, name), data)
    }
    const get = (target: Construct, rawPath: string) =>
      fetch(`${target.url}${rawPath}`, { signal: AbortSignal.timeout(LIMIT_MS) })

    it('starts a clone with byte files and no hidden store, and keeps their bytes in the hidden store', async () => {
      await makeBase(RING_HASH, [RING2_HASH])
      await putBase(`bytes/${RING_HASH}.png`, RING)
      await putBase(`bytes/${RING2_HASH}.png`, RING2)

      const started = await start({ product: undefined })

      expect(lines.filter((line) => line.includes('warning') || line.includes('problem'))).toEqual([])
      expect(started.hub.read().bytes).toEqual({
        [RING_HASH]: describeBytes(RING),
        [RING2_HASH]: describeBytes(RING2),
      })
      expect(new Uint8Array(await readFile(path.join(base, `.wishem/blobs/${RING_HASH}`)))).toEqual(RING)
      expect(new Uint8Array(await readFile(path.join(base, `.wishem/blobs/${RING2_HASH}`)))).toEqual(RING2)
      const response = await get(started, `/bytes/${RING2_HASH}`)
      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING2)
    })

    it('warns for a byte file with wrong bytes, starts, and writes the file again from the hidden store', async () => {
      await makeBase(RING_HASH, [])
      await putBase(`bytes/${RING_HASH}.png`, RING2)
      await putBase(`.wishem/blobs/${RING_HASH}`, RING)

      await start({ product: undefined })
      const end = await writeAfter(0, 'store')

      expect(lines).toContain(
        `wishem: warning in bytes/${RING_HASH}.png: the bytes do not agree with the hash, so they are ignored`,
      )
      expect(end.bytesWritten).toEqual([`bytes/${RING_HASH}.png`])
      expect(new Uint8Array(await readFile(path.join(base, `bytes/${RING_HASH}.png`)))).toEqual(RING)
    })

    it('rejects a clone with no byte files and no hidden store for an entity value', async () => {
      await makeBase(RING_HASH, [])

      const problems = await expectModelError(start({ product: undefined }))

      expect(problems).toHaveLength(1)
      expect(problems[0].message).toContain(`Entity ${E1} has the value "${RING_HASH}"`)
      expect(problems[0].message).toContain(`in the component ${cid(E1, CT_IMG)} for the field "bytes" of "Image"`)
      expect(problems[0].message).toContain('no asset file, no byte file, and no file of the hidden store')
    })

    it('starts with one warning for an item image with no bytes anywhere, and no entry for it', async () => {
      await makeBase(undefined, [H4])

      const started = await start({ product: undefined })

      const warnings = lines.filter((line) => line.includes(H4))
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain('and no asset file, no byte file, and no file of the hidden store holds bytes')
      expect(started.hub.read().bytes).toEqual({})
    })
  })

  describe('at the start, state.json is the truth', () => {
    it('starts a clone with the map and no hidden store, and writes the bytes to the hidden store', async () => {
      await makeProduct([[A1, RING_HASH]], [mapEntry(A1, 'assets/ring.png')])
      await put('assets/ring.png', RING)
      const model = JSON.parse(await readFile(p('state.json'), 'utf8')) as { assets: unknown }

      const started = await start()
      await writeAfter(0)

      expect(productPart(started).assets).toEqual(model.assets)
      expect(lines.filter((line) => line.includes('changed while no construct ran'))).toEqual([])
      expect(new Uint8Array(await readFile(p(`.wishem/blobs/${RING_HASH}`)))).toEqual(RING)
      expect(await readdir(p('assets'))).toEqual(['ring.png'])
      expect(writesOf('product')[0]).toEqual({
        written: [],
        removed: [],
        bytesWritten: [],
        bytesRemoved: [],
        held: false,
      })
    })

    it('sends the new bytes of a file that changed while no construct ran', async () => {
      await makeProduct([[A1, RING_HASH]], [mapEntry(A1, 'assets/ring.png')])
      await put('assets/ring.png', RING2)
      await blob(RING)

      const started = await start()
      const scan = await scanAfter(0)
      await until(() => hashOf(productPart(started), A1) === RING2_HASH, 'the new hash')
      await writeAfter(0)

      expect(lines).toContain(
        `wishem: ${p('assets/ring.png')} changed while no construct ran, so its new bytes are sent`,
      )
      expect(scan.submitted.map((input) => input.type)).toEqual(['product-bytes/add', 'product/set-field'])
      expect(started.hub.record().map((input) => input.type)).toEqual(['product-bytes/add', 'product/set-field'])
      expect(started.hub.record().map((input) => input.source)).toEqual(['product-files', 'product-files'])
      const state = JSON.parse(await readFile(p('state.json'), 'utf8')) as { assets: Model['assets'] }
      expect(state.assets[0].components[0].fields[FLD_BYTES]).toBe(RING2_HASH)
    })

    it('starts with an edit that has no earlier bytes', async () => {
      await makeProduct([[A1, RING_HASH]], [mapEntry(A1, 'assets/ring.png')])
      await put('assets/ring.png', RING2)

      const started = await start()
      await scanAfter(0)
      await until(() => hashOf(productPart(started), A1) === RING2_HASH, 'the new hash')

      expect(started.hub.read()['product-bytes']).toEqual({ [RING2_HASH]: describeBytes(RING2) })
    })

    it.each([
      ['distinct', [H4, BAD_HASH]],
      ['equal', [H4, H4]],
    ])('takes in two distinct changed files with %s old hashes and no earlier bytes', async (_name, olds) => {
      await makeProduct(
        [
          [A1, olds[0]],
          [A2, olds[1]],
        ],
        [mapEntry(A1, 'assets/one.png'), mapEntry(A2, 'assets/two.png')],
      )
      await put('assets/one.png', RING)
      await put('assets/two.png', RING2)

      const started = await start()
      await until(
        () => hashOf(productPart(started), A1) === RING_HASH && hashOf(productPart(started), A2) === RING2_HASH,
        'the new hashes',
      )
      await writeAfter(0)

      expect(lines).toContain(
        `wishem: ${p('assets/one.png')} changed while no construct ran, so its new bytes are sent`,
      )
      expect(lines).toContain(
        `wishem: ${p('assets/two.png')} changed while no construct ran, so its new bytes are sent`,
      )
      expect(started.hub.read()['product-bytes']).toEqual({
        [RING_HASH]: describeBytes(RING),
        [RING2_HASH]: describeBytes(RING2),
      })
      const state = JSON.parse(await readFile(p('state.json'), 'utf8')) as { assets: Model['assets'] }
      expect(state.assets.map((item) => item.components[0].fields[FLD_BYTES])).toEqual([RING_HASH, RING2_HASH])
      await started.close()

      lines = []
      const again = await start()
      expect(hashOf(productPart(again), A2)).toBe(RING2_HASH)
      expect(lines.filter((line) => line.includes('changed while no construct ran'))).toEqual([])
    })

    it('writes a missing asset file again from the hidden store', async () => {
      await makeProduct([[A1, RING_HASH]], [mapEntry(A1, 'assets/ring.png')])
      await blob(RING)

      const started = await start()
      const write = await writeAfter(0)

      expect(lines).toContain(
        `wishem: ${p('assets/ring.png')} does not exist, so it is written again from the hidden store`,
      )
      expect(write.written).toEqual(['assets/ring.png'])
      expect(new Uint8Array(await readFile(p('assets/ring.png')))).toEqual(RING)
      expect(hashOf(productPart(started), A1)).toBe(RING_HASH)
    })

    it('finds the files of a project with no map, and writes the map in the first write job', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      const model = JSON.parse(await readFile(p('state.json'), 'utf8')) as { assets: unknown }

      const started = await start()
      await writeAfter(0)

      expect(productPart(started).assets).toEqual(model.assets)
      expect(JSON.parse(await readFile(p('asset-files.json'), 'utf8'))).toEqual({
        files: [mapEntry(A1, 'assets/ring.png')],
      })
      expect(await readdir(p('assets'))).toEqual(['ring.png'])
    })

    it('sends a save of the file of a project with no map that comes before the first write job', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)

      // The save is before the watch, so the first scan reads it before each write job.
      const started = await start({ onStart: () => saveInOneStep('assets/ring.png', RING2) })
      const scan = await scanAfter(0)

      expect(scan.submitted.map((input) => input.type)).toEqual(['product-bytes/add', 'product/set-field'])
      await until(() => hashOf(productPart(started), A1) === RING2_HASH, 'the new hash')
    })

    it('keeps the path of a changed file with no earlier bytes when a write job comes before the first scan', async () => {
      await makeProduct([[A1, RING_HASH]], [mapEntry(A1, 'assets/ring.png')])
      await put('assets/ring.png', RING2)

      const started = await start({
        onStart: async (hub) => {
          const port = hub.attach({ id: 'page-input', kind: 'input' })
          await port.submit(storeInputs().setField({ component: cid(E1, CT_TXT), field: FLD_TITLE, value: 'Bye' }))
          port.close()
          await writeAfter(0)
        },
      })
      await until(() => hashOf(productPart(started), A1) === RING2_HASH, 'the new hash')

      expect(await readdir(p('assets'))).toEqual(['ring.png'])
      expect(JSON.parse(await readFile(p('asset-files.json'), 'utf8'))).toEqual({
        files: [mapEntry(A1, 'assets/ring.png')],
      })
    })

    it('keeps the asset file of the model folder in the hidden store before it returns', async () => {
      await mkdir(path.join(base, 'assets'))
      await writeFile(path.join(base, 'assets', 'ring.png'), RING)
      await writeFile(path.join(base, 'definitions', `${CT_IMG}.json`), JSON.stringify(imageType))
      await writeFile(path.join(base, 'state.json'), JSON.stringify({ entities: [], assets: [asset(A1, RING_HASH)] }))

      await start({ product: undefined })

      expect(new Uint8Array(await readFile(path.join(base, '.wishem', 'blobs', RING_HASH)))).toEqual(RING)
    })

    it('prints the warning of a map that is not valid, for the product with its prefix', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('asset-files.json', '{"files": 3}')
      await put('assets/ring.png', RING)

      await start()

      expect(lines.filter((line) => line.includes('the map of the asset files is not valid'))).toEqual([
        `wishem: warning in ${path.resolve(product, 'asset-files.json')}: the map of the asset files is not valid, so it is ignored`,
      ])
    })

    it('prints the warning of a map that is not valid, for the model folder', async () => {
      await mkdir(path.join(base, 'assets'))
      await writeFile(path.join(base, 'assets', 'ring.png'), RING)
      await writeFile(path.join(base, 'definitions', `${CT_IMG}.json`), JSON.stringify(imageType))
      await writeFile(path.join(base, 'state.json'), JSON.stringify({ entities: [], assets: [asset(A1, RING_HASH)] }))
      await writeFile(path.join(base, 'asset-files.json'), '{"files": 3}')

      await start({ product: undefined })

      expect(lines.filter((line) => line.includes('the map of the asset files is not valid'))).toHaveLength(1)
    })

    it('leaves out an entry with a path that is not valid and keeps each other entry', async () => {
      await makeProduct(
        [
          [A1, RING_HASH],
          [A2, RING2_HASH],
        ],
        [mapEntry(A1, 'assets/a\\b.png'), mapEntry(A2, 'assets/ring-two.png')],
      )
      await put('assets/ring.png', RING)
      await blob(RING2)

      const started = await start()
      await writeAfter(0)

      expect(lines.filter((line) => line.includes('is not a path'))).toEqual([
        `wishem: warning in ${path.resolve(product, 'asset-files.json')}: the path "assets/a\\b.png" is not a path "assets/<name>", so its entry is ignored`,
      ])
      expect(lines.filter((line) => line.includes('is not valid'))).toEqual([])
      expect(lines).toContain(
        `wishem: ${p('assets/ring-two.png')} does not exist, so it is written again from the hidden store`,
      )
      expect(new Uint8Array(await readFile(p('assets/ring-two.png')))).toEqual(RING2)
      expect(hashOf(productPart(started), A2)).toBe(RING2_HASH)
      expect(JSON.parse(await readFile(p('asset-files.json'), 'utf8'))).toEqual({
        files: [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring-two.png')],
      })
    })

    it('prints the warning of a map that is not valid for an entry with a field that is not a string', async () => {
      await makeProduct([[A1, RING_HASH]], [{ ...mapEntry(A1, 'assets/ring.png'), path: 3 }])
      await put('assets/ring.png', RING)

      await start()

      expect(lines.filter((line) => line.includes('the map of the asset files is not valid'))).toEqual([
        `wishem: warning in ${path.resolve(product, 'asset-files.json')}: the map of the asset files is not valid, so it is ignored`,
      ])
      expect(lines.filter((line) => line.includes('is not a path'))).toEqual([])
    })

    it('gives a second file to the second of two values with the same hash', async () => {
      await makeProduct([
        [A1, RING_HASH],
        [A2, RING_HASH],
      ])
      await put('assets/ring.png', RING)

      const started = await start()
      await writeAfter(0)

      const names = (await readdir(p('assets'))).filter((name) => name !== 'ring.png')
      expect(names).toHaveLength(1)
      expect(new Uint8Array(await readFile(p(`assets/${names[0]}`)))).toEqual(RING)
      expect(hashOf(productPart(started), A2)).toBe(RING_HASH)
      expect(JSON.parse(await readFile(p('asset-files.json'), 'utf8'))).toEqual({
        files: [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, `assets/${names[0]}`)],
      })
    })

    it('keeps both asset files of two files with the same bytes', async () => {
      await makeProduct(
        [
          [A1, RING_HASH],
          [A2, RING_HASH],
        ],
        [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring-copy.png')],
      )
      await put('assets/ring.png', RING)
      await put('assets/ring-copy.png', RING)

      const started = await start()
      const write = await writeAfter(0)

      expect(write.removed).toEqual([])
      expect(await readdir(p('assets'))).toEqual(['ring-copy.png', 'ring.png'])
      expect(hashOf(productPart(started), A2)).toBe(RING_HASH)
      expect(JSON.parse(await readFile(p('asset-files.json'), 'utf8'))).toEqual({
        files: [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring-copy.png')],
      })
      expect(new Uint8Array(await readFile(p(`.wishem/blobs/${RING_HASH}`)))).toEqual(RING)
    })

    it('gives a new file to the second entry of a map with one path in two entries', async () => {
      await makeProduct(
        [
          [A1, RING_HASH],
          [A2, RING_HASH],
        ],
        [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring.png')],
      )
      await put('assets/ring.png', RING)

      await start()
      await writeAfter(0)

      expect(await readdir(p('assets'))).toEqual(['ring-2.png', 'ring.png'])
      expect(JSON.parse(await readFile(p('asset-files.json'), 'utf8'))).toEqual({
        files: [mapEntry(A1, 'assets/ring.png'), mapEntry(A2, 'assets/ring-2.png')],
      })
    })
  })

  describe('the test options carry the ID of the store', () => {
    it('calls onAssetScan and onAssetWrite with store and product', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)

      await start()
      await writeAfter(0)
      await writeAfter(0, 'store')
      await scanAfter(0)
      await scanAfter(0, 'store')

      expect([...new Set(scans.map((item) => item.store))].sort()).toEqual(['product', 'store'])
      expect([...new Set(writes.map((item) => item.store))].sort()).toEqual(['product', 'store'])
    })
  })

  describe('a construct writes and reads bytes by hash', () => {
    it('writes new bytes with one add, and reads them back', async () => {
      await makeProduct([])
      const started = await start()
      await writeAfter(0)

      const result = await started.bytes.product.put(RING)

      expect(result).toEqual({
        ok: true,
        hash: RING_HASH,
        entry: { mediaType: 'image/png', size: 75, width: 2, height: 2 },
      })
      expect(started.hub.record().filter((input) => input.type === 'product-bytes/add')).toHaveLength(1)
      expect(await started.bytes.product.read(RING_HASH)).toEqual(RING)
      expect(started.hub.read()['product-bytes']).toEqual({ [RING_HASH]: describeBytes(RING) })
    })

    it('gives the same hash and one add for equal bytes', async () => {
      await makeProduct([])
      const started = await start()

      const [first, second] = await Promise.all([started.bytes.product.put(RING), started.bytes.product.put(RING)])
      const third = await started.bytes.product.put(RING)

      expect([first, second, third].map((result) => result.ok && result.hash)).toEqual([
        RING_HASH,
        RING_HASH,
        RING_HASH,
      ])
      expect(started.hub.record().filter((input) => input.type === 'product-bytes/add')).toHaveLength(1)
    })

    it('gives the rejection of the hub when the hub is stopped', async () => {
      await makeProduct([])
      const started = await start()
      started.hub.stop()

      const result = await started.bytes.product.put(RING)

      expect(result).toMatchObject({ ok: false, reason: 'not-running' })
      expect(result.ok ? [] : result.problems).toEqual(expect.any(Array))
    })

    it('gives no value for a hash with no bytes, and for text that is not a hash', async () => {
      await makeProduct([])
      const started = await start()

      expect(await started.bytes.product.read(BAD_HASH)).toBeUndefined()
      expect(await started.bytes.product.read('../state.json')).toBeUndefined()
    })

    it('has an entry for the store and for the product', async () => {
      await makeProduct([])
      const started = await start()
      expect(Object.keys(started.bytes).sort()).toEqual(['product', 'store'])
      const alone = await startConstruct({ folder: base, port: 0, log: () => undefined })
      try {
        expect(Object.keys(alone.bytes)).toEqual(['store'])
      } finally {
        await alone.close()
      }
    })

    it('gives the asset file the name of put', async () => {
      await makeProduct([])
      const started = await start()
      await writeAfter(0)
      const put = await started.bytes.product.put(RING, { name: 'iron-ring' })
      expect(put.ok).toBe(true)
      const sender = started.hub.attach({ id: 'sender', kind: 'input' })

      const result = await sender.submit(storeInputs('product').addAsset(asset(A3, RING_HASH)))
      await until(() => writesOf('product').some((write) => write.written.length > 0), 'the write of the asset file')

      expect(result.ok).toBe(true)
      expect(writesOf('product').flatMap((write) => write.written)).toEqual(['assets/iron-ring.png'])
      expect(new Uint8Array(await readFile(p('assets/iron-ring.png')))).toEqual(RING)
    })
  })

  describe('a construct serves the bytes of its stores', () => {
    const get = (target: Construct, rawPath: string) =>
      fetch(`${target.url}${rawPath}`, { signal: AbortSignal.timeout(LIMIT_MS) })
    const bytesOf = async (response: Response) => new Uint8Array(await response.arrayBuffer())

    it('serves the bytes of an asset file of the product with the headers of D3', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      const started = await start()
      await writeAfter(0)

      const response = await get(started, `/bytes/${RING_HASH}`)

      expect(response.status).toBe(200)
      expect(await bytesOf(response)).toEqual(RING)
      expect(response.headers.get('content-type')).toBe('image/png')
      expect(response.headers.get('content-length')).toBe('75')
      expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
      expect(response.headers.get('vary')).toBe('Origin')
    })

    it('serves a new version after its entry exists, and still serves the old hash', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      const started = await start()
      await writeAfter(0)
      const scanned = scansOf('product').length

      await saveInOneStep('assets/ring.png', RING2)
      await scanAfter(scanned)
      await until(
        () => RING2_HASH in (started.hub.read()['product-bytes'] as ByteIndexPart),
        'the entry of the new hash',
      )

      const fresh = await get(started, `/bytes/${RING2_HASH}`)
      const old = await get(started, `/bytes/${RING_HASH}`)

      expect(fresh.status).toBe(200)
      expect(await bytesOf(fresh)).toEqual(RING2)
      expect(old.status).toBe(200)
      expect(await bytesOf(old)).toEqual(RING)
    })

    it('serves the bytes while onStart is set', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      const started = await start({ onStart: () => undefined })
      await writeAfter(0)

      const response = await get(started, `/bytes/${RING_HASH}`)

      expect(response.status).toBe(200)
      expect(await bytesOf(response)).toEqual(RING)
    })

    it('answers 404 for a hash with no entry', async () => {
      await makeProduct([[A1, RING_HASH]])
      await put('assets/ring.png', RING)
      const started = await start()
      await writeAfter(0)

      const response = await get(started, `/bytes/${RING2_HASH}`)

      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({ error: 'No bytes for this hash' })
      expect(response.headers.get('cache-control')).toBe('no-store')
    })

    it('answers 404 with an error message for a path that is not known', async () => {
      await makeProduct([])
      const started = await start()

      const response = await get(started, '/snapshot')

      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({ error: expect.any(String) })
    })

    it('serves the bytes of the store store for a construct with no product', async () => {
      const started = await start({ product: undefined })
      const stored = await started.bytes.store.put(RING)
      expect(stored.ok).toBe(true)

      const response = await get(started, `/bytes/${RING_HASH}`)

      expect(response.status).toBe(200)
      expect(await bytesOf(response)).toEqual(RING)
    })
  })
})
