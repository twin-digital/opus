import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { ModelSubsystem, SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { createByteIndex } from './byte-index.js'
import type { Model } from './model.js'
import {
  HELD_STORE_MESSAGE,
  PRODUCT_LOADER_ID,
  PRODUCT_LOAD_ID,
  createModelLoad,
  holdStore,
  isModelLoaded,
} from './model-load.js'
import type { ModelLoadPart } from './model-load.js'
import { PROBLEMS_REPORTER_ID, createProblems, problemsInputs } from './problems.js'
import { createStore, storeInputs } from './store.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const ENT2 = 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const C1 = 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'
const C2 = 'c_8b2f5c3e-0d4a-4f69-8c71-2e3d4f5a6b7c'

const entity = (id: string, component: string, title: string) => ({
  id,
  enabled: true,
  components: [{ id: component, type: CT, enabled: true, fields: { [FLD]: title } }],
})

const definitions = [{ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' as const }] }]

const twoEntities: Model = {
  assets: [],
  definitions,
  entities: [entity(ENT, C1, 'Wishem'), entity(ENT2, C2, 'Footer')],
}

const EMPTY: Model = { assets: [], definitions: [], entities: [] }
const product = storeInputs('product')

/**
 * Stands for the writes store of the update subsystem: it applies the store, and it
 * applies a `set-field` write of the input `script/write` through the same store.
 */
const writesOf = (store: ModelSubsystem<Model>): ModelSubsystem<Model> => ({
  ...store,
  inputs: [...store.inputs, 'script/write'],
  apply: (part, input, context) => {
    if (input.type !== 'script/write') {
      return store.apply(part, input, context)
    }
    const made = product.setField({ component: C1, field: FLD, value: 'Written' })
    return store.apply(part, { ...input, type: made.type, payload: made.payload }, context)
  },
})

const start = (loaded: boolean) => {
  const hub = createHub({
    subsystems: [
      createProblems(),
      createByteIndex({ id: 'product-bytes' }),
      createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded }),
      writesOf(
        holdStore(createStore({ id: 'product', byteIndex: 'product-bytes' }), {
          load: PRODUCT_LOAD_ID,
          loader: PRODUCT_LOADER_ID,
        }),
      ),
    ],
    checkpointInterval: 50,
    recordLimit: 100,
  })
  const loader = hub.attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
  const page = hub.attach({ id: 'page-1-input', kind: 'input' })
  const reporter = hub.attach({ id: PROBLEMS_REPORTER_ID, kind: 'input' })
  hub.start()
  const load = () => hub.read()[PRODUCT_LOAD_ID] as ModelLoadPart
  const store = () => hub.read().product as Model
  return { hub, loader, page, reporter, load, store }
}

const refusedWith = (result: SubmitResult) => {
  expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  return result.ok ? [] : result.problems.map((problem) => problem.message)
}

describe('the load part and the held store in a hub', () => {
  it('loads the model from the loader', async () => {
    const { loader, load, store } = start(false)
    expect(load()).toEqual({ loaded: false })
    expect(await loader.submit(product.replaceModel(twoEntities))).toMatchObject({ ok: true })
    expect(load()).toEqual({ loaded: true })
    expect(store().entities.map((each) => each.id)).toEqual([ENT, ENT2])
  })

  it('refuses a replace-model from another source and keeps both parts', async () => {
    const { hub, page, load, store } = start(false)
    const before = store()
    expect(refusedWith(await page.submit(product.replaceModel(twoEntities)))).toEqual([HELD_STORE_MESSAGE])
    expect(load()).toEqual({ loaded: false })
    expect(store()).toBe(before)
    expect(hub.record()).toHaveLength(0)
  })

  it('refuses an entity while held and keeps the part', async () => {
    const { hub, page, store } = start(false)
    const before = store()
    const result = await page.submit(product.addEntity(entity(ENT, C1, 'New')))
    expect(refusedWith(result)).toEqual([HELD_STORE_MESSAGE])
    expect(store()).toBe(before)
    expect(hub.record()).toHaveLength(0)
  })

  it('refuses the write of a script while held and keeps the part', async () => {
    const { page, store } = start(false)
    const before = store()
    expect(refusedWith(await page.submit({ type: 'script/write' }))).toEqual([HELD_STORE_MESSAGE])
    expect(store()).toBe(before)
  })

  it('applies an entity and the write of a script after the load', async () => {
    const { loader, page, store } = start(false)
    await loader.submit(product.replaceModel({ ...twoEntities, entities: [entity(ENT, C1, 'Wishem')] }))
    expect(await page.submit(product.addEntity(entity(ENT2, C2, 'Footer')))).toMatchObject({ ok: true })
    expect(store().entities.map((each) => each.id)).toEqual([ENT, ENT2])
    expect(await page.submit({ type: 'script/write' })).toMatchObject({ ok: true })
    expect(store().entities[0]?.components[0]?.fields[FLD]).toBe('Written')
  })

  it('applies each input as a store that is not held when the first part is loaded', async () => {
    const { page, load, store } = start(true)
    expect(isModelLoaded(load())).toBe(true)
    expect(await page.submit(product.replaceModel(twoEntities))).toMatchObject({ ok: true })
    expect(store().entities).toHaveLength(2)
  })

  it('restores the part and the store together with a rewind across the load', async () => {
    const { loader, page, reporter, load, store } = start(false)
    expect(
      await reporter.submit(
        problemsInputs.set({ key: 'model', problems: [{ severity: 'error', message: 'Broken', source: 'model' }] }),
      ),
    ).toMatchObject({ ok: true })
    await loader.submit(product.replaceModel(twoEntities))
    expect(load()).toEqual({ loaded: true })
    expect(store().entities).toHaveLength(2)
    expect(await page.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(load()).toEqual({ loaded: false })
    expect(store()).toEqual(EMPTY)
    expect(await page.submit(hubInputs.rewind(2))).toMatchObject({ ok: true })
    expect(load()).toEqual({ loaded: true })
    expect(store()).toEqual(twoEntities)
  })
})
