import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { ApplyContext, RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import type { Model } from './model.js'
import {
  HELD_STORE_MESSAGE,
  PRODUCT_LOADER_ID,
  PRODUCT_LOAD_ID,
  createModelLoad,
  holdStore,
  isModelLoaded,
} from './model-load.js'
import { createStore, storeInputs } from './store.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const C1 = 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'

const model: Model = {
  assets: [],
  definitions: [{ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }],
  entities: [
    { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }] },
  ],
}

const recorded = (source: string, input: { type: string; payload?: unknown }): RecordedInput => ({
  seq: 1,
  source,
  type: input.type,
  payload: input.payload ?? null,
})

const contextOf = (loaded: unknown): ApplyContext => ({ read: () => ({ [PRODUCT_LOAD_ID]: loaded }) })

const refusalOf = (run: () => unknown): InputRefusedError => {
  try {
    run()
  } catch (error) {
    if (error instanceof InputRefusedError) {
      return error
    }
    throw error
  }
  throw new Error('The input was accepted.')
}

const load = (loaded: boolean) => createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded })
const held = () =>
  holdStore(createStore({ id: 'product', model }), { load: PRODUCT_LOAD_ID, loader: PRODUCT_LOADER_ID })
const replace = storeInputs('product').replaceModel(model)

describe('the names', () => {
  it('has the IDs and the message of the product', () => {
    expect(PRODUCT_LOAD_ID).toBe('product-load')
    expect(PRODUCT_LOADER_ID).toBe('product-loader')
    expect(HELD_STORE_MESSAGE).toBe(
      'The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.',
    )
  })
})

describe('createModelLoad', () => {
  it('has the ID product-load, the input product/replace-model, and the first part of the option', () => {
    const subsystem = load(false)
    expect(subsystem.id).toBe('product-load')
    expect(subsystem.inputs).toEqual(['product/replace-model'])
    expect(subsystem.initial).toEqual({ loaded: false })
    expect(load(true).initial).toEqual({ loaded: true })
  })

  it('takes an ID', () => {
    expect(createModelLoad({ id: 'other', store: 'product', loader: 'x', loaded: false }).id).toBe('other')
  })

  it('gives { loaded: true } for a replace-model of the loader', () => {
    const subsystem = load(false)
    const next = subsystem.apply(subsystem.initial, recorded(PRODUCT_LOADER_ID, replace), contextOf(undefined))
    expect(next).toEqual({ loaded: true })
  })

  it('keeps the same part for a replace-model of another source', () => {
    const subsystem = load(false)
    const next = subsystem.apply(subsystem.initial, recorded('page-1-input', replace), contextOf(undefined))
    expect(next).toBe(subsystem.initial)
  })

  it('keeps the same part when it is already loaded', () => {
    const subsystem = load(true)
    const next = subsystem.apply(subsystem.initial, recorded(PRODUCT_LOADER_ID, replace), contextOf(undefined))
    expect(next).toBe(subsystem.initial)
  })

  it('is frozen', () => {
    expect(Object.isFrozen(load(false).initial)).toBe(true)
  })
})

describe('isModelLoaded', () => {
  it.each([
    [{ loaded: true }, true],
    [{ loaded: false }, false],
    [undefined, true],
    [null, true],
  ])('gives the answer for %j', (part, answer) => {
    expect(isModelLoaded(part)).toBe(answer)
  })
})

describe('holdStore', () => {
  const store = createStore({ id: 'product', model })
  const operations = store.inputs

  it('has the ID, the inputs, and the first part of the store', () => {
    const subsystem = held()
    expect(subsystem.id).toBe('product')
    expect(subsystem.inputs).toEqual(store.inputs)
    expect(subsystem.initial).toEqual(store.initial)
  })

  it.each(operations)('refuses %s while not loaded', (type) => {
    const subsystem = held()
    const error = refusalOf(() =>
      subsystem.apply(subsystem.initial, recorded('client', { type, payload: {} }), contextOf({ loaded: false })),
    )
    expect(error.problems).toEqual([{ message: HELD_STORE_MESSAGE }])
  })

  it('refuses a replace-model of another source while not loaded', () => {
    const subsystem = held()
    const error = refusalOf(() =>
      subsystem.apply(subsystem.initial, recorded('page-1-input', replace), contextOf({ loaded: false })),
    )
    expect(error.problems.map((problem) => problem.message)).toEqual([HELD_STORE_MESSAGE])
  })

  it('applies a replace-model of the loader while not loaded', () => {
    const subsystem = held()
    const next = subsystem.apply(
      subsystem.initial,
      recorded(PRODUCT_LOADER_ID, storeInputs('product').replaceModel({ ...model, entities: [] })),
      contextOf({ loaded: false }),
    )
    expect(next.entities).toEqual([])
  })

  it('applies the same input as the store when loaded', () => {
    const subsystem = held()
    const input = recorded('client', storeInputs('product').setField({ component: C1, field: FLD, value: 'Changed' }))
    const context = contextOf({ loaded: true })
    expect(subsystem.apply(subsystem.initial, input, context)).toEqual(store.apply(store.initial, input, context))
    expect(subsystem.apply(subsystem.initial, input, context).entities[0]?.components[0]?.fields[FLD]).toBe('Changed')
  })

  it('applies as the store when there is no load part', () => {
    const subsystem = held()
    const input = recorded('client', storeInputs('product').setField({ component: C1, field: FLD, value: 'Changed' }))
    expect(subsystem.apply(subsystem.initial, input, { read: () => ({}) }).entities).toHaveLength(1)
  })
})
