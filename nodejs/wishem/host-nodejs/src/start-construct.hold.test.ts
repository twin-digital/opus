import { createHash } from 'node:crypto'
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { HELD_STORE_MESSAGE, ModelError, PRODUCT_LOAD_ID, storeInputs } from '@thrashplay/wishem-core'
import type { Model, ProblemsPart } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { HELD_MESSAGE } from './model-problems.js'
import { startConstruct } from './start-construct.js'
import type { Construct, ConstructOptions } from './start-construct.js'
import { breakComma, copyProblemModel, PROBLEM_MODEL } from './test/problem-model.js'

const WAIT_MS = 5000
const QUIET_MS = 2000
const TEST_MS = 60_000
const COIN = 'ct_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const VALUE = 'fld_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const HEALTH_COMPONENT = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const NEW_ENTITY = 'e_9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const MAX = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'

/**
 * The SHA-256 of each file of a folder, by relative path, with `.wishem/`. A folder has an entry with a `/` at its end.
 */
const snapshot = async (folder: string): Promise<Record<string, string>> => {
  const result: Record<string, string> = {}
  const walk = async (relative: string): Promise<void> => {
    for (const entry of await readdir(path.join(folder, relative), { withFileTypes: true })) {
      const name = path.join(relative, entry.name)
      if (entry.isDirectory()) {
        result[`${name}/`] = ''
        await walk(name)
      } else {
        result[name] = createHash('sha256')
          .update(await readFile(path.join(folder, name)))
          .digest('hex')
      }
    }
  }
  await walk('')
  return result
}

describe('startConstruct with the option holdProduct', () => {
  let base: string
  let product: string
  let lines: string[]
  let construct: Construct | undefined
  let socket: WebSocket | undefined
  let link: RemoteLink | undefined

  const start = async (options: Partial<ConstructOptions> = {}) => {
    construct = await startConstruct({
      folder: base,
      product,
      port: 0,
      problems: true,
      holdProduct: true,
      log: (line) => lines.push(line),
      ...options,
    })
    return construct
  }
  const connect = async (target: Construct) => {
    socket = new WebSocket(target.linkUrl)
    link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [
      { id: 'page-input', kind: 'input' },
    ])
    return link.ports['page-input']
  }
  const part = () => construct?.hub.read()[PRODUCT_LOAD_ID]
  const productModel = () => construct?.hub.read().product as Model
  const rows = () => (construct?.hub.read().problems as Partial<ProblemsPart> | undefined)?.model
  const waitFor = (check: () => boolean, what: string) =>
    vi.waitFor(
      () => {
        if (!check()) {
          throw new Error(`no ${what}`)
        }
      },
      { timeout: WAIT_MS, interval: 25 },
    )
  const fixture = (name: string) => readFile(path.join(PROBLEM_MODEL, name), 'utf8')
  // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
  const quiet = () => new Promise((resolve) => setTimeout(resolve, QUIET_MS))

  beforeEach(async () => {
    lines = []
    construct = undefined
    socket = undefined
    link = undefined
    base = await copyProblemModel('wishem-hold-base-')
    product = await copyProblemModel('wishem-hold-product-')
    await breakComma(product)
  })

  afterEach(async () => {
    link?.close()
    socket?.terminate()
    await construct?.close()
    await rm(base, { recursive: true, force: true })
    await rm(product, { recursive: true, force: true })
  })

  it(
    'holds the product, refuses its inputs, writes no file, and loads it after a repair and again after a rewind',
    async () => {
      const before = await snapshot(product)

      // 1. The start
      const started = await start()
      expect(started.productHeld).toBe(true)
      expect(part()).toEqual({ loaded: false })
      expect(productModel()).toEqual({ definitions: [], entities: [], assets: [] })
      await waitFor(() => rows() !== undefined, 'the rows of the held product')
      expect(rows()).toEqual([
        {
          severity: 'error',
          message: 'the text is not valid JSON',
          source: 'model',
          file: 'state.json',
          line: 18,
          column: 5,
        },
        { severity: 'message', message: HELD_MESSAGE, source: 'model' },
      ])
      expect(lines).toContain(`wishem: problem in ${path.join(product, 'state.json')}:18:5: the text is not valid JSON`)

      // 2. The inputs
      const client = await connect(started)
      const refused = await client.submit(storeInputs('product').addEntity({ id: NEW_ENTITY, components: [] }))
      expect(refused).toMatchObject({ ok: false, reason: 'invalid', problems: [{ message: HELD_STORE_MESSAGE }] })
      const applied = await client.submit(storeInputs('store').addEntity({ id: NEW_ENTITY, components: [] }))
      expect(applied.ok).toBe(true)

      // 3. No file of the product changes
      await quiet()
      expect(await snapshot(product)).toEqual(before)

      // 4. Another fault
      await writeFile(
        path.join(product, 'definitions', 'coin.json'),
        JSON.stringify({ id: COIN, label: 'Coin', fields: [{ id: VALUE, label: 'Value', type: 'nope' }] }),
      )
      await writeFile(path.join(product, 'state.json'), await fixture('state.json'))
      await waitFor(() => rows()?.some((row) => row.file === 'definitions/coin.json') === true, 'the new rows')
      expect(part()).toEqual({ loaded: false })

      // 5. The repair
      const heldAt = construct?.hub.record().at(-1)?.seq ?? 0
      await writeFile(path.join(product, 'definitions', 'coin.json'), await fixture('definitions/coin.json'))
      await waitFor(() => (part() as { loaded: boolean }).loaded, 'the load')
      expect(productModel().entities).toHaveLength(2)
      await waitFor(() => rows() === undefined, 'the end of the rows')
      expect(lines).toContain('wishem: product: the model is correct: 2 component types, 2 entities')

      // 6. A save after the load
      const set = await client.submit(
        storeInputs('product').setField({ component: HEALTH_COMPONENT, field: MAX, value: 99 }),
      )
      expect(set.ok).toBe(true)
      await vi.waitFor(
        async () => {
          expect(await readFile(path.join(product, 'state.json'), 'utf8')).toContain('99')
        },
        { timeout: WAIT_MS, interval: 25 },
      )

      // 7. A rewind to before the load
      const afterSave = await snapshot(product)
      expect((await client.submit(hubInputs.rewind(heldAt))).ok).toBe(true)
      expect(part()).toEqual({ loaded: false })
      expect(productModel().entities).toEqual([])
      await quiet()
      expect(await snapshot(product)).toEqual(afterSave)
      await waitFor(
        () => (part() as { loaded: boolean }).loaded && productModel().entities.length === 2,
        'the second load',
      )
      expect(JSON.stringify(productModel())).toContain('99')
    },
    TEST_MS,
  )

  it('starts with the part loaded for a correct product', async () => {
    await cp(PROBLEM_MODEL, product, { recursive: true })

    const started = await start()

    expect(started.productHeld).toBe(false)
    expect(part()).toEqual({ loaded: true })
    expect(productModel().entities).toHaveLength(2)
    expect(rows()).toBeUndefined()
  })

  it('rejects the put of bytes while the product is held', async () => {
    const started = await start()

    await expect(started.bytes.product.put(new Uint8Array([1, 2, 3]))).rejects.toThrow(
      'the model of the product is not correct',
    )
    await expect(started.bytes.product.ensure('sha256-' + '0'.repeat(64))).resolves.toBeUndefined()
  })

  it('throws a ModelError for a product folder that does not exist', async () => {
    const missing = path.join(product, 'nothing')
    const error = await start({ product: missing }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems[0].message).toBe(`the model folder ${missing} does not exist`)
  })

  it('throws a ModelError for a workbench model that is not correct', async () => {
    await cp(PROBLEM_MODEL, product, { recursive: true })
    await breakComma(base)
    const error = await start().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems).toEqual([
      expect.objectContaining({ message: 'the text is not valid JSON', source: 'state.json', line: 18, column: 5 }),
    ])
  })

  it('throws a ModelError with no option holdProduct', async () => {
    const error = await start({ holdProduct: false }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems[0].source).toBe(path.join(product, 'state.json'))
  })

  it('throws an error for the option holdProduct with no product', async () => {
    await expect(start({ product: undefined })).rejects.toThrow('the option holdProduct needs a product')
  })
})
