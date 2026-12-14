// @vitest-environment node
// Steps 1 to 7 of the test guide of the change 955: the assets of the workbench model through `startWorkbench`, the tool
// server, and a link client.
// Limits: start 15 s, connect 5 s, each tool call 5 s, each wait for a file 5 s, each rewind 5 s, close 10 s.
// The expected time of each step is less than 1 second. The timeout of each test is the sum of its limits plus 20 %.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { ASSET_FILES_ID, readAssetFilesPart, storeInputs, type Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { assetItems } from './components/assets.js'
import { H2, RING2 } from './test/start-bytes-guide.js'

const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')

const START_LIMIT_MS = 15_000
const STEP_LIMIT_MS = 5_000
const CLOSE_LIMIT_MS = 10_000
const HOOK_MS = 30_000

const within = <T>(promise: Promise<T>, ms: number, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

interface AssetWriteLog {
  store: string
  written: string[]
  removed: string[]
}

interface State {
  entities: { id: string; components: { id: string; fields: Record<string, unknown> }[] }[]
  assets?: { id: string; components: { fields: Record<string, unknown> }[] }[]
}

const RING_A = {
  palette: { '.': 'transparent', a: '#8a8f98' },
  rows: ['.a.', 'a.a', '.a.'],
}
const RING_B = {
  palette: { '.': 'transparent', b: '#5b6068' },
  rows: ['bb.', 'b.b', '.bb'],
}

const walk = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()

describe('the test guide of the assets of the workbench model', () => {
  let folder = ''
  let copies = 0
  const closers: (() => Promise<void> | void)[] = []
  const log: AssetWriteLog[] = []
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-workbench-assets-'))
    copies = 0
    log.length = 0
  })

  afterEach(async () => {
    try {
      for (const close of closers.splice(0).reverse()) {
        await close()
      }
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }, HOOK_MS)

  /**
   * Copies the model of the base workbench, and the sample product when `withProduct`, to a new folder.
   */
  const makeCopy = (withProduct: boolean) => {
    copies += 1
    const root = join(folder, `copy-${String(copies)}`)
    cpSync(baseModel, join(root, 'model'), { recursive: true })
    if (withProduct) {
      cpSync(join(sample, 'model'), join(root, 'product'), { recursive: true })
    }
    return { model: join(root, 'model'), product: withProduct ? join(root, 'product') : undefined, root }
  }

  /**
   * Resolves when `check` holds: now, after each end of a write of the storage, and after each write of an asset file.
   */
  const eventually = (check: () => boolean, what: string) =>
    within(
      new Promise<void>((resolve) => {
        const test = () => {
          let held = false
          try {
            held = check()
          } catch {
            // A file is not there yet.
          }
          if (held) {
            listeners.delete(test)
            resolve()
          }
        }
        listeners.add(test)
        test()
      }),
      STEP_LIMIT_MS,
      what,
    ).finally(() => {
      listeners.clear()
    })

  /**
   * Resolves when a call of `onAssetWrite` at or after `from` of the store `store` holds `file`.
   */
  const untilWrite = (file: string, from: number, kind: 'written' | 'removed' = 'written') =>
    eventually(
      () => log.slice(from).some((write) => write.store === 'store' && write[kind].includes(file)),
      `a write of ${file}`,
    )

  const startAll = async (
    copy: { model: string; product: string | undefined },
    ports?: { page: number; hub: number },
  ) => {
    const workbench: Workbench = await within(
      startWorkbench({
        model: copy.model,
        ...(copy.product === undefined ? {} : { product: copy.product }),
        viewTypes: false,
        port: ports?.page ?? 0,
        hubPort: ports?.hub ?? 0,
        log: () => undefined,
        onStorageIdle: notify,
        onAssetWrite: (store, write) => {
          log.push({ store, written: [...write.written], removed: [...write.removed] })
          notify()
        },
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    let closed = false
    const close = async () => {
      if (!closed) {
        closed = true
        await within(workbench.close(), CLOSE_LIMIT_MS, 'the close of the workbench')
      }
    }
    closers.push(close)
    const construct = (await hostModule.startConstruct.mock.results.at(-1)?.value) as Construct
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'workbench-assets-guide', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      STEP_LIMIT_MS,
      'the connect of the client',
    )
    closers.push(() => client.close())
    const call = async (tool: string, args: Record<string, unknown>) => {
      const result = await within(
        client.callTool({ name: tool, arguments: args }),
        STEP_LIMIT_MS,
        `the call of ${tool}`,
      )
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent as Record<string, unknown>,
      }
    }
    const openGuideLink = async (): Promise<RemoteLink> => {
      const link = await within(
        webSocketChannel(new WebSocket(workbench.linkUrl)).then((channel) =>
          openLink(channel, [{ id: 'guide', kind: 'input' }]),
        ),
        STEP_LIMIT_MS,
        'the link of the guide',
      )
      closers.push(() => {
        link.close()
      })
      return link
    }
    return { workbench, construct, call, openGuideLink, close }
  }

  type Started = Awaited<ReturnType<typeof startAll>>

  const stateOf = (model: string) => JSON.parse(readFileSync(join(model, 'state.json'), 'utf8')) as State
  const blobOf = (model: string, hash: string) => join(model, '.wishem', 'blobs', hash)
  const filesOf = (model: string) => JSON.parse(readFileSync(join(model, 'asset-files.json'), 'utf8')) as unknown

  /**
   * The labels that the panel shows for the assets of the workbench model of a joined state.
   */
  const labelsOf = (state: Readonly<Record<string, unknown>>) =>
    assetItems(state.store as Model, readAssetFilesPart(state[ASSET_FILES_ID])).map((item) => item.label)

  const assetFor = (model: string, id: string) => (stateOf(model).assets ?? []).find((asset) => asset.id === id)

  /**
   * Step 1: the type `Image`, the image `first`, and the asset `first`.
   */
  const stepOne = async (copy: { model: string; product: string | undefined }, started: Started) => {
    const { call } = started
    const from = log.length
    const type = await call('addComponentType', {
      target: 'workbench',
      label: 'Image',
      fields: [{ label: 'image', type: 'bytes', accept: ['image/png'] }],
    })
    expect(type.isError).toBe(false)
    const image = type.structured.componentType as string
    const imageField = (type.structured.fields as string[])[0]
    const put = await call('putImage', { target: 'workbench', name: 'first', pixels: RING_A })
    expect(put.isError).toBe(false)
    const hash1 = put.structured.hash as string
    const added = await call('addAsset', {
      target: 'workbench',
      components: [{ type: image, fields: { [imageField]: hash1 } }],
    })
    expect(added.isError).toBe(false)
    const first = added.structured.asset as string
    await untilWrite('assets/first.png', from)
    await eventually(
      () => assetFor(copy.model, first)?.components[0]?.fields[imageField] === hash1,
      'the asset in state.json',
    )
    return { image, imageField, hash1, first, addAssetSeq: added.structured.seq as number, from }
  }

  /**
   * Step 2: the type `Generator`, the asset `second`, the entity with `[first]`, and `add-reference` of `second`.
   */
  const stepTwo = async (
    copy: { model: string; product: string | undefined },
    started: Started,
    one: Awaited<ReturnType<typeof stepOne>>,
  ) => {
    const { call } = started
    const link = await started.openGuideLink()
    const generator = await call('addComponentType', {
      target: 'workbench',
      label: 'Generator',
      fields: [{ label: 'outputs', type: 'asset-list', requires: one.image }],
    })
    expect(generator.isError).toBe(false)
    const generatorType = generator.structured.componentType as string
    const outputs = (generator.structured.fields as string[])[0]
    const from = log.length
    const put = await call('putImage', { target: 'workbench', name: 'second', pixels: RING_B })
    const hash2 = put.structured.hash as string
    expect(hash2).not.toBe(one.hash1)
    const added = await call('addAsset', {
      target: 'workbench',
      components: [{ type: one.image, fields: { [one.imageField]: hash2 } }],
    })
    expect(added.isError).toBe(false)
    const second = added.structured.asset as string
    const entity = await call('addEntity', {
      target: 'workbench',
      components: [{ type: generatorType, fields: { [outputs]: [one.first] } }],
    })
    expect(entity.isError).toBe(false)
    const entityId = entity.structured.entity as string
    const component = (entity.structured.components as string[])[0]
    await untilWrite('assets/second.png', from)
    const port = link.ports.guide
    const list = () => {
      const part = port.read().store as Model
      return part.entities.find((item) => item.id === entityId)?.components[0]?.fields[outputs]
    }
    expect(list()).toEqual([one.first])
    const reference = (id: string) => storeInputs('store').addReference({ component, field: outputs, reference: id })
    const result = await within(port.submit(reference(second)), STEP_LIMIT_MS, 'the add-reference of second')
    expect(result).toMatchObject({ ok: true })
    const listInState = () =>
      stateOf(copy.model).entities.find((item) => item.id === entityId)?.components[0]?.fields[outputs]
    await eventually(
      () => JSON.stringify(listInState()) === JSON.stringify([one.first, second]),
      'outputs in state.json',
    )
    return { link, port, generatorType, outputs, hash2, second, entityId, component, list, listInState, reference }
  }

  // Sum: start 15, connect 5, 3 calls 15, 3 waits 15. Timeout: 50 s plus 20 %.
  it('step 1: a candidate of the workbench with a product', { timeout: 60_000 }, async () => {
    const copy = makeCopy(true)
    const productBefore = walk(copy.product as string).map((file) => [file, readFileSync(file, 'utf8')])
    const started = await startAll(copy)
    const one = await stepOne(copy, started)
    expect((stateOf(copy.model).assets ?? []).map((asset) => asset.id)).toEqual([one.first])
    expect(readdirSync(join(copy.model, 'assets'))).toEqual(['first.png'])
    expect(JSON.stringify(filesOf(copy.model))).toContain('first.png')
    await eventually(
      () => JSON.stringify(labelsOf(started.construct.hub.read())) === JSON.stringify(['first']),
      'the label first',
    )
    expect(
      readFileSync(join(copy.model, 'assets', 'first.png'))
        .subarray(1, 4)
        .toString(),
    ).toBe('PNG')
    expect(
      readFileSync(blobOf(copy.model, one.hash1)).equals(readFileSync(join(copy.model, 'assets', 'first.png'))),
    ).toBe(true)
    // The only change of the product: the blob of the put.
    const productBlob = blobOf(copy.product as string, one.hash1)
    expect(walk(copy.product as string)).toEqual([...productBefore.map(([file]) => file), productBlob].sort())
    expect(productBefore.map(([file]) => [file, readFileSync(file, 'utf8')])).toEqual(productBefore)
    expect(readFileSync(productBlob).equals(readFileSync(blobOf(copy.model, one.hash1)))).toBe(true)
  })

  // Sum: step 1 (45), 4 calls 20, link 5, submit 5, 2 waits 10. Timeout: 85 s plus 20 %.
  it('step 2: an asset-list field and an add-reference', { timeout: 102_000 }, async () => {
    const copy = makeCopy(true)
    const started = await startAll(copy)
    const one = await stepOne(copy, started)
    const two = await stepTwo(copy, started, one)
    expect(two.list()).toEqual([one.first, two.second])
    expect(two.listInState()).toEqual([one.first, two.second])
  })

  // Parts: step 2 (85), 3 calls 15, 3 submits 15, 1 call 5, 1 submit 5, 1 wait 5 = 130 s. Timeout: 162 s.
  it('steps 3 and 4: the refused references and the refused removal', { timeout: 162_000 }, async () => {
    const copy = makeCopy(true)
    const started = await startAll(copy)
    const one = await stepOne(copy, started)
    const two = await stepTwo(copy, started, one)
    const { port, outputs, component, entityId, reference } = two
    const record = () => started.construct.hub.record().filter((input) => input.type !== 'changes/report').length

    // Step 3
    const productType = await started.call('addComponentType', {
      target: 'product',
      label: 'Photo',
      fields: [{ label: 'image', type: 'bytes', accept: ['image/png'] }],
    })
    expect(productType.isError).toBe(false)
    const productPut = await started.call('putImage', { target: 'product', name: 'photo', pixels: RING_B })
    expect(productPut.isError).toBe(false)
    const productAdded = await started.call('addAsset', {
      target: 'product',
      components: [
        {
          type: productType.structured.componentType as string,
          fields: { [(productType.structured.fields as string[])[0]]: productPut.structured.hash as string },
        },
      ],
    })
    expect(productAdded.isError).toBe(false)
    const sampleAsset = productAdded.structured.asset as string
    expect((started.construct.hub.read().product as Model).assets.map((asset) => asset.id)).toContain(sampleAsset)
    const stateText = () => readFileSync(join(copy.model, 'state.json'), 'utf8')
    const textBefore = stateText()
    const partBefore = port.read().store
    const stateBefore = stateOf(copy.model)
    const recordBefore = record()
    const again = await within(port.submit(reference(two.second)), STEP_LIMIT_MS, 'the second add-reference')
    expect(again).toMatchObject({ ok: true })
    expect(record()).toBe(recordBefore + 1)
    expect(port.read().store).toBe(partBefore)
    const refusedEntity = await within(port.submit(reference(entityId)), STEP_LIMIT_MS, 'add-reference of an entity')
    const refusedProduct = await within(
      port.submit(reference(sampleAsset)),
      STEP_LIMIT_MS,
      'add-reference of an asset of the product',
    )
    for (const [result, id] of [
      [refusedEntity, entityId],
      [refusedProduct, sampleAsset],
    ] as const) {
      expect(result).toMatchObject({
        ok: false,
        reason: 'invalid',
        problems: [{ message: `No asset has the ID "${id}"`, path: ['payload', 'reference'] }],
      })
    }
    expect(port.read().store).toBe(partBefore)
    expect(record()).toBe(recordBefore + 1)
    expect(stateText()).toBe(textBefore)

    // Step 4
    const before = record()
    const removed = await started.call('removeAsset', { target: 'workbench', asset: one.first })
    expect(removed.isError).toBe(true)
    expect(removed.text).toContain(entityId)
    expect(removed.text).toContain('outputs')
    expect(removed.text).toContain('0')
    expect(removed.text).toContain(one.first)
    expect(record()).toBe(before)
    const removal = await within(
      port.submit(storeInputs('store').removeReference({ component, field: outputs, reference: one.first })),
      STEP_LIMIT_MS,
      'the remove-reference of first',
    )
    expect(removal).toMatchObject({ ok: true })
    expect(two.list()).toEqual([two.second])
    await eventually(() => JSON.stringify(two.listInState()) === JSON.stringify([two.second]), 'outputs in state.json')
    // The write of the accepted removal follows the refusals: a late write of a refusal shows in the file.
    const expected = structuredClone(stateBefore)
    const item = expected.entities.find((entity) => entity.id === entityId)
    if (item) {
      item.components[0].fields[outputs] = [two.second]
    }
    expect(stateOf(copy.model)).toEqual(expected)
    expect(assetFor(copy.model, one.first)).toBeDefined()
    expect(existsSync(join(copy.model, 'assets', 'first.png'))).toBe(true)
  })

  // Parts: step 2 (85), 1 submit 5, 1 wait 5, 2 rewinds 10, 4 waits 20 = 125 s. Timeout: 144 s.
  it('step 5: a rewind restores the list and a rewind before the asset removes it', { timeout: 144_000 }, async () => {
    const copy = makeCopy(true)
    const started = await startAll(copy)
    const one = await stepOne(copy, started)
    const two = await stepTwo(copy, started, one)
    const { port, outputs, component } = two
    const removal = await within(
      port.submit(storeInputs('store').removeReference({ component, field: outputs, reference: one.first })),
      STEP_LIMIT_MS,
      'the remove-reference of first',
    )
    expect(removal).toMatchObject({ ok: true })
    const removalSeq = (removal as { seq: number }).seq
    expect(two.list()).toEqual([two.second])
    await eventually(() => JSON.stringify(two.listInState()) === JSON.stringify([two.second]), 'outputs in state.json')

    const back = await within(port.submit(hubInputs.rewind(removalSeq - 1)), STEP_LIMIT_MS, 'the rewind of the removal')
    expect(back).toMatchObject({ ok: true })
    expect(two.list()).toEqual([one.first, two.second])
    await eventually(
      () => JSON.stringify(two.listInState()) === JSON.stringify([one.first, two.second]),
      'outputs in state.json after the rewind',
    )

    const mark = log.length
    const clear = await within(
      port.submit(hubInputs.rewind(one.addAssetSeq - 1)),
      STEP_LIMIT_MS,
      'the rewind before addAsset',
    )
    expect(clear).toMatchObject({ ok: true })
    const part = port.read().store as Model
    expect(part.assets).toEqual([])
    expect(part.entities.some((item) => item.components.some((c) => c.type === two.generatorType))).toBe(false)
    expect(part.definitions.map((definition) => definition.id)).toContain(one.image)
    expect(part.definitions.map((definition) => definition.id)).not.toContain(two.generatorType)
    await untilWrite('assets/first.png', mark, 'removed')
    await untilWrite('assets/second.png', mark, 'removed')
    await eventually(
      () =>
        (stateOf(copy.model).assets ?? []).length === 0 &&
        !JSON.stringify(stateOf(copy.model).entities).includes(two.generatorType),
      'state.json after the rewind',
    )
    expect(readdirSync(join(copy.model, 'assets'))).toEqual([])
    expect(existsSync(blobOf(copy.model, one.hash1))).toBe(true)
    expect(existsSync(blobOf(copy.model, two.hash2))).toBe(true)
  })

  // Sum: step 2 (85), close 10, start 15, connect 5, link 5, 1 fetch 5, 2 waits 10. Timeout: 135 s plus 20 %.
  it('step 6: a restart and a hand edit of an asset file', { timeout: 162_000 }, async () => {
    const copy = makeCopy(true)
    const started = await startAll(copy)
    const one = await stepOne(copy, started)
    const two = await stepTwo(copy, started, one)
    await started.close()

    const second = await startAll(copy)
    const link = await second.openGuideLink()
    const port = link.ports.guide
    const part = port.read().store as Model
    expect(part.assets.map((asset) => asset.id)).toEqual([one.first, two.second])
    const listed = part.entities.find((item) => item.id === two.entityId)?.components[0]?.fields[two.outputs]
    expect(listed).toEqual([one.first, two.second])
    expect(labelsOf(port.read())).toEqual(['first', 'second'])
    const entries = port.read().bytes as Record<string, unknown>
    expect(Object.hasOwn(entries, one.hash1)).toBe(true)
    expect(Object.hasOwn(entries, two.hash2)).toBe(true)
    const response = await within(
      fetch(`${second.workbench.pageUrl}bytes/${one.hash1}`, { signal: AbortSignal.timeout(STEP_LIMIT_MS) }),
      STEP_LIMIT_MS,
      'the fetch of the bytes',
    )
    expect(response.status).toBe(200)
    const body = Buffer.from(await response.arrayBuffer())
    expect(body.equals(readFileSync(join(copy.model, 'assets', 'first.png')))).toBe(true)

    // The hand edit: a temporary file and a rename.
    const sets = () => second.construct.hub.record().filter((input) => input.type === 'store/set-field')
    const setsBefore = sets().length
    const temporary = join(copy.model, 'assets', '.save-first.png')
    writeFileSync(temporary, Buffer.from(RING2, 'base64'))
    renameSync(temporary, join(copy.model, 'assets', 'first.png'))
    await eventually(
      () => (port.read().bytes as Record<string, unknown>)[H2] !== undefined && sets().length === setsBefore + 1,
      'the hand edit in the record and the part bytes',
    )
    expect(sets()).toHaveLength(setsBefore + 1)
    expect((sets().at(-1)?.payload as { value: unknown }).value).toBe(H2)
    await eventually(
      () => assetFor(copy.model, one.first)?.components[0]?.fields[one.imageField] === H2,
      'the new hash in state.json',
    )
  })

  // Sum: start 15, connect 5, 3 calls 15, 2 waits 10, close 10, start 15, connect 5, link 5, 1 fetch 5. Timeout: 85 s plus 20 %.
  it('step 7: a workbench with no product', { timeout: 102_000 }, async () => {
    const copy = makeCopy(false)
    const started = await startAll(copy)
    const one = await stepOne(copy, started)
    expect(readdirSync(join(copy.model, 'assets'))).toEqual(['first.png'])
    expect(JSON.stringify(filesOf(copy.model))).toContain('first.png')
    expect(existsSync(blobOf(copy.model, one.hash1))).toBe(true)
    expect(readdirSync(copy.root)).toEqual(['model'])
    await started.close()

    const again = await startAll(copy)
    const link = await again.openGuideLink()
    const part = link.ports.guide.read().store as Model
    expect(part.assets.map((asset) => asset.id)).toEqual([one.first])
    const response = await within(
      fetch(`${again.workbench.pageUrl}bytes/${one.hash1}`, { signal: AbortSignal.timeout(STEP_LIMIT_MS) }),
      STEP_LIMIT_MS,
      'the fetch of the bytes',
    )
    expect(response.status).toBe(200)
    expect(Buffer.from(await response.arrayBuffer()).equals(readFileSync(blobOf(copy.model, one.hash1)))).toBe(true)
    expect(readdirSync(copy.root)).toEqual(['model'])
  })
})
