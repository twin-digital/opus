import { access, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  attachProblemList,
  createAssetFilesPart,
  createByteIndex,
  createModelLoad,
  createProblems,
  createStore,
  holdStore,
  PRODUCT_ASSET_FILES_ID,
  PRODUCT_LOAD_ID,
  PRODUCT_LOADER_ID,
} from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model, ProblemList, ProblemsPart } from '@thrashplay/wishem-core'
import { createHub, hubInputs, InputRefusedError } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HELD_MESSAGE } from './model-problems.js'
import { attachProductLoader } from './product-loader.js'
import type { ProductLoader } from './product-loader.js'
import { RING, RING_HASH } from './test/bytes.js'
import { addRingAsset, breakComma, copyProblemModel, IMAGE_ASSET, PROBLEM_MODEL } from './test/problem-model.js'

const WAIT_MS = 5000
const TEST_MS = 30_000
const COIN = 'ct_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const VALUE = 'fld_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const STAYS = 'wishem: product: the product stays empty until its files are correct'

describe('attachProductLoader', () => {
  let folder: string
  let hub: Hub
  let problems: ProblemList
  let lines: string[]
  let reads: string[]
  let loaded: { model: Model }[]
  let loader: ProductLoader | undefined
  let refuse: boolean
  let gate: Promise<void> | undefined
  let entered: number

  const part = () => hub.read()[PRODUCT_LOAD_ID] as { loaded: boolean }
  const rows = () => (problems.current() as Partial<ProblemsPart>).model
  const product = () => hub.read().product as Model
  const waitFor = (check: () => boolean, what: string) =>
    vi.waitFor(
      () => {
        if (!check()) {
          throw new Error(`no ${what}`)
        }
      },
      { timeout: WAIT_MS, interval: 10 },
    )
  const nextRead = (count: number) => waitFor(() => reads.length >= count, `read ${String(count)}`)
  const save = (name: string, text: string) => writeFile(path.join(folder, name), text)
  const fixtureState = () => readFile(path.join(PROBLEM_MODEL, 'state.json'), 'utf8')
  const breakCoin = () =>
    save(
      path.join('definitions', 'coin.json'),
      JSON.stringify({ id: COIN, label: 'Coin', fields: [{ id: VALUE, label: 'Value', type: 'nope' }] }),
    )
  const refusing = (store: ModelSubsystem<Model>): ModelSubsystem<Model> => ({
    ...store,
    apply: (current, input, context) => {
      if (refuse && input.type === 'product/replace-model') {
        throw new InputRefusedError([{ message: 'the store refuses the model' }])
      }
      return store.apply(current, input, context)
    },
  })

  const start = (options: { loaded?: boolean } = {}) => {
    hub = createHub({
      subsystems: [
        createProblems(),
        createByteIndex({ id: 'product-bytes' }),
        createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded: options.loaded ?? false }),
        refusing(
          holdStore(createStore({ id: 'product', byteIndex: 'product-bytes' }), {
            load: PRODUCT_LOAD_ID,
            loader: PRODUCT_LOADER_ID,
          }),
        ),
        createAssetFilesPart({ id: PRODUCT_ASSET_FILES_ID }),
      ],
    })
    problems = attachProblemList(hub)
    hub.start()
    loader = attachProductLoader({
      folder,
      hub,
      log: (line) => lines.push(line),
      problems,
      targets: () => [],
      onLoaded: (first) => loaded.push(first),
      onRead: (result) => reads.push(result),
      beforeApply: async () => {
        entered += 1
        await gate
      },
    })
    loader.watch()
  }

  beforeEach(async () => {
    folder = await copyProblemModel('wishem-loader-')
    lines = []
    reads = []
    loaded = []
    refuse = false
    gate = undefined
    entered = 0
    loader = undefined
  })

  afterEach(async () => {
    await loader?.close()
    hub.stop()
    problems.close()
    await rm(folder, { recursive: true, force: true })
  })

  it(
    'sets the rows of a held product at the first read, and prints the lines',
    async () => {
      await breakComma(folder)
      start()
      await nextRead(1)
      await waitFor(() => rows() !== undefined, 'rows')

      expect(reads).toEqual(['held'])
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
      expect(lines).toEqual([
        `wishem: problem in ${path.join(folder, 'state.json')}:18:5: the text is not valid JSON`,
        STAYS,
      ])
      expect(part()).toEqual({ loaded: false })
      expect(product()).toEqual({ definitions: [], entities: [], assets: [] })
    },
    TEST_MS,
  )

  it(
    'changes the rows and prints the lines only when a save gives other rows',
    async () => {
      await breakComma(folder)
      start()
      await nextRead(1)
      const first = lines.length

      // The same text again: the same rows.
      await save('state.json', await readFile(path.join(folder, 'state.json'), 'utf8'))
      await nextRead(2)
      expect(lines).toHaveLength(first)

      // A different fault.
      await breakCoin()
      await save('state.json', await fixtureState())
      await waitFor(() => rows()?.some((row) => row.file === 'definitions/coin.json') === true, 'the new rows')

      expect(rows()?.map((row) => row.file)).toContain('definitions/coin.json')
      expect(rows()?.at(-1)).toEqual({ severity: 'message', message: HELD_MESSAGE, source: 'model' })
      expect(lines.slice(first).filter((line) => line === STAYS)).toHaveLength(1)
      expect(lines.slice(first).some((line) => line.includes('definitions'))).toBe(true)
      expect(part()).toEqual({ loaded: false })
    },
    TEST_MS,
  )

  it(
    'gives exactly one more read for a save during a held read',
    async () => {
      await breakComma(folder)
      let release: () => void = () => undefined
      gate = new Promise<void>((resolve) => {
        release = resolve
      })
      start()
      await waitFor(() => entered === 1, 'the first read at the hold point')

      // The first read read the broken file and waits. The save repairs the folder.
      await writeFile(path.join(folder, 'state.json'), await fixtureState())
      expect(reads).toEqual([])
      gate = undefined
      release()
      await waitFor(() => part().loaded, 'the load')
      await nextRead(2)

      expect(reads).toEqual(['held', 'loaded'])
      // A canary read shows that no third read ran before it.
      await save('state.json', await fixtureState())
      expect(reads).toEqual(['held', 'loaded'])
    },
    TEST_MS,
  )

  it(
    'runs the five steps of the load in order, and calls onLoaded one time',
    async () => {
      await addRingAsset(folder, RING, RING_HASH)
      const correct = await readFile(path.join(folder, 'state.json'), 'utf8')
      await save('state.json', correct.slice(0, -3))
      start()
      await nextRead(1)
      expect(reads).toEqual(['held'])
      const mark = hub.record().length

      await save('state.json', correct)
      await waitFor(() => part().loaded, 'the load')
      await waitFor(() => rows() === undefined && loaded.length === 1, 'the end of the load')

      const applied = hub
        .record()
        .slice(mark)
        .map((input) => `${input.source} ${input.type}`)
      expect(applied).toEqual([
        `${PRODUCT_LOADER_ID} product-bytes/add`,
        `${PRODUCT_LOADER_ID} product/replace-model`,
        `${PRODUCT_LOADER_ID} product-asset-files/set`,
        'problems-reporter problems/set',
      ])
      expect(loaded).toHaveLength(1)
      expect(loaded[0].model).toEqual(product())
      expect(Object.keys(hub.read()['product-bytes'] as ByteIndexPart)).toEqual([RING_HASH])
      expect(hub.read()[PRODUCT_ASSET_FILES_ID]).toEqual({ [IMAGE_ASSET]: ['assets/ring.png'] })
      expect(lines.at(-1)).toBe('wishem: product: the model is correct: 3 component types, 2 entities, 1 asset')
      await access(path.join(folder, '.wishem', 'blobs', RING_HASH))
    },
    TEST_MS,
  )

  it(
    'stays held with rows when the store refuses the model, and loads at the next save',
    async () => {
      refuse = true
      start()
      await nextRead(1)
      expect(reads).toEqual(['refused'])
      expect(part()).toEqual({ loaded: false })
      expect(rows()).toEqual([
        { severity: 'error', message: 'the store refuses the model', source: 'model' },
        { severity: 'message', message: HELD_MESSAGE, source: 'model' },
      ])
      expect(loaded).toEqual([])

      refuse = false
      await save('state.json', await fixtureState())
      await waitFor(() => part().loaded, 'the load')
      expect(reads).toContain('loaded')
      expect(loaded).toHaveLength(1)
    },
    TEST_MS,
  )

  it(
    'holds a model with a hash that has no bytes',
    async () => {
      await addRingAsset(folder, RING, RING_HASH)
      await unlink(path.join(folder, 'assets', 'ring.png'))
      start()
      await nextRead(1)

      expect(reads).toEqual(['held'])
      expect(rows()?.[0]).toMatchObject({ severity: 'error', source: 'model' })
      expect(rows()?.at(-1)?.message).toBe(HELD_MESSAGE)
    },
    TEST_MS,
  )

  it(
    'loads again after a rewind to before the load, and calls onLoaded one time',
    async () => {
      await breakComma(folder)
      start()
      await nextRead(1)
      const before = hub.record().at(-1)?.seq ?? 0
      await save('state.json', await fixtureState())
      await waitFor(() => part().loaded && loaded.length === 1, 'the load')
      expect(product().entities).toHaveLength(2)

      const client = hub.attach({ id: 'client', kind: 'input' })
      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)
      expect(part()).toEqual({ loaded: false })
      expect(product().entities).toEqual([])
      await waitFor(() => part().loaded && product().entities.length === 2, 'the second load')

      expect(loaded).toHaveLength(1)
      expect(reads.at(-1)).toBe('loaded')
    },
    TEST_MS,
  )

  it(
    'gives no input and no read after close',
    async () => {
      await breakComma(folder)
      let release: () => void = () => undefined
      gate = new Promise<void>((resolve) => {
        release = resolve
      })
      start()
      await waitFor(() => entered === 1, 'the read at the hold point')
      await save('state.json', await fixtureState())
      const mark = hub.record().length
      const closing = loader?.close()
      release()
      await closing

      await save('state.json', '{ "entities": [')
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(hub.record()).toHaveLength(mark)
      expect(reads).toEqual([])
      expect(part()).toEqual({ loaded: false })
    },
    TEST_MS,
  )

  it(
    'keeps its bytes while held: it reads the hidden store, refuses a put, and gives no entry',
    async () => {
      await breakComma(folder)
      start()
      await nextRead(1)

      await expect(loader?.bytes.put(RING)).rejects.toThrow('the model of the product is not correct')
      await expect(loader?.bytes.ensure(RING_HASH)).resolves.toBeUndefined()
      await expect(loader?.bytes.read(RING_HASH)).resolves.toBeUndefined()
      expect(loader?.bytes.fileOf('a', 'c', 'f')).toBeUndefined()
    },
    TEST_MS,
  )

  it('is not used with the part loaded: a read of a loaded part does nothing', async () => {
    start({ loaded: true })
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(reads).toEqual([])
  })
})
