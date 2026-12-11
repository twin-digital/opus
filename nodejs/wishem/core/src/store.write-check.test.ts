import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { InputProblem, ModelSubsystem } from '@thrashplay/wishem-hub'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bytesProblems } from './byte-index.js'
import { isEqual } from './equality.js'
import type { FieldValue, Model } from './model.js'
import { createStore } from './store.js'
import type { FieldWrite } from './store.js'
import { validateModel } from './validate-model.js'

vi.mock('./validate-model.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./validate-model.js')>()
  return { ...original, validateModel: vi.fn(original.validateModel) }
})

vi.mock('./byte-index.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./byte-index.js')>()
  return { ...original, bytesProblems: vi.fn(original.bytesProblems) }
})

const CT = 'ct_10000000-0000-4000-8000-000000000001'
const NAME = 'fld_10000000-0000-4000-8000-000000000001'
const SIZE = 'fld_10000000-0000-4000-8000-000000000002'
const LIT = 'fld_10000000-0000-4000-8000-000000000003'
const OWNER = 'fld_10000000-0000-4000-8000-000000000004'
const E = 'e_10000000-0000-4000-8000-000000000001'
const A = 'a_10000000-0000-4000-8000-000000000001'
const K = 'c_10000000-0000-4000-8000-000000000001'
const KA = 'c_10000000-0000-4000-8000-000000000002'

const component = (id: string): Model['entities'][number]['components'][number] => ({
  id,
  type: CT,
  enabled: true,
  fields: { [NAME]: 'a', [SIZE]: 1, [LIT]: false },
})

const model = (): Model => ({
  definitions: [
    {
      id: CT,
      label: 'Lamp',
      fields: [
        { id: NAME, label: 'name', type: 'string' },
        { id: SIZE, label: 'size', type: 'number' },
        { id: LIT, label: 'lit', type: 'boolean' },
        { id: OWNER, label: 'owner', type: 'reference' },
      ],
    },
  ],
  entities: [{ id: E, enabled: true, components: [component(K)] }],
  assets: [{ id: A, enabled: true, components: [component(KA)] }],
})

/**
 * Calls `apply` with the payload itself, so that `NaN` and `Infinity` reach the store.
 */
const apply = (store: ModelSubsystem<Model>, type: string, payload: unknown, joined: object = {}): Model =>
  store.apply(store.initial, { seq: 1, source: 'test', type, payload }, { read: () => ({ ...joined }) })

const problemsOf = (run: () => unknown): readonly InputProblem[] => {
  try {
    run()
  } catch (error) {
    if (error instanceof InputRefusedError) {
      return error.problems
    }
    throw error
  }
  throw new Error('The input was not refused')
}

/**
 * The result of the check of the whole model for the model with each field set, or cleared with no value.
 */
const wholeCheck = (...changes: [id: string, field: string, value?: FieldValue][]): Model => {
  const next = model()
  for (const [id, field, value] of changes) {
    const target = [...next.entities, ...next.assets]
      .flatMap((owner) => owner.components)
      .find((item) => item.id === id)
    if (target === undefined) {
      throw new Error('No component')
    }
    const { [field]: _cleared, ...rest } = target.fields
    target.fields = value === undefined ? rest : { ...rest, [field]: value }
  }
  const result = validateModel(next)
  if (!result.ok) {
    throw new Error('The model is not correct')
  }
  return result.model
}

const set = (id: string, field: string, value: unknown): FieldWrite => ({
  type: 'set-field',
  payload: { component: id, field, value: value as FieldValue },
})

const clear = (id: string, field: string): FieldWrite => ({
  type: 'clear-field',
  payload: { component: id, field },
})

beforeEach(() => {
  vi.mocked(validateModel).mockClear()
  vi.mocked(bytesProblems).mockClear()
})

describe('the same result as the check of the whole model', () => {
  it.each([
    ['string', K, NAME, 'b'],
    ['number', K, SIZE, 3],
    ['boolean', K, LIT, true],
    ['number of an asset', KA, SIZE, 3],
  ])('gives the part of the check for a %s', (_name, id, field, value) => {
    const store = createStore({ model: model() })
    const expected = wholeCheck([id, field, value])
    const single = apply(store, 'store/set-field', { component: id, field, value })
    const listed = apply(store, 'store/write-fields', { writes: [set(id, field, value)] })
    expect(isEqual(single, expected)).toBe(true)
    expect(isEqual(listed, expected)).toBe(true)
  })

  it.each([
    ['string', NAME],
    ['number', SIZE],
    ['boolean', LIT],
  ])('gives the part of the check for a cleared %s', (_name, field) => {
    const store = createStore({ model: model() })
    const expected = wholeCheck([K, field])
    expect(isEqual(apply(store, 'store/clear-field', { component: K, field }), expected)).toBe(true)
    expect(isEqual(apply(store, 'store/write-fields', { writes: [clear(K, field)] }), expected)).toBe(true)
  })

  const refused = (owner: string, list: 'entities' | 'assets', field: string, text: string, type: string) => ({
    message: `${owner} has the value ${text} for the field "${
      type === 'number' ? 'size'
      : type === 'boolean' ? 'lit'
      : 'name'
    }" of "Lamp", but the type of the field is "${type}"`,
    path: [list, 0, 'components', 0, 'fields', field],
  })

  it.each([
    ['a string in a number field', K, SIZE, 'far', refused(`Entity ${E}`, 'entities', SIZE, '"far"', 'number')],
    ['NaN', K, SIZE, Number.NaN, refused(`Entity ${E}`, 'entities', SIZE, 'NaN', 'number')],
    ['Infinity', K, SIZE, Number.POSITIVE_INFINITY, refused(`Entity ${E}`, 'entities', SIZE, 'Infinity', 'number')],
    ['a number in a boolean field', K, LIT, 1, refused(`Entity ${E}`, 'entities', LIT, '1', 'boolean')],
    ['a number in a string field', K, NAME, 7, refused(`Entity ${E}`, 'entities', NAME, '7', 'string')],
    [
      'a string in a number field of an asset',
      KA,
      SIZE,
      'far',
      refused(`Asset ${A}`, 'assets', SIZE, '"far"', 'number'),
    ],
  ])('refuses %s with the message and the path of the check', (_name, id, field, value, problem) => {
    const store = createStore({ model: model() })
    expect(problemsOf(() => apply(store, 'store/set-field', { component: id, field, value }))).toEqual([problem])
    expect(problemsOf(() => apply(store, 'store/write-fields', { writes: [set(id, field, value)] }))).toEqual([problem])
  })
})

describe('the calls of validateModel', () => {
  it('makes no call for a set-field of a number', () => {
    const store = createStore({ model: model() })
    vi.mocked(validateModel).mockClear()
    const next = apply(store, 'store/set-field', { component: K, field: SIZE, value: 3 })
    expect(validateModel).toHaveBeenCalledTimes(0)
    expect(next).toEqual(wholeCheck([K, SIZE, 3]))
  })

  it('makes no call for a clear-field of a number', () => {
    const store = createStore({ model: model() })
    vi.mocked(validateModel).mockClear()
    apply(store, 'store/clear-field', { component: K, field: SIZE })
    expect(validateModel).toHaveBeenCalledTimes(0)
  })

  it('makes no call for write-fields with 18 scalar writes', () => {
    const store = createStore({ model: model() })
    vi.mocked(validateModel).mockClear()
    const writes = Array.from({ length: 18 }, (_, i) => set(i % 2 === 0 ? K : KA, SIZE, i + 2))
    const next = apply(store, 'store/write-fields', { writes })
    expect(validateModel).toHaveBeenCalledTimes(0)
    expect(next).toEqual(wholeCheck([K, SIZE, 18], [KA, SIZE, 19]))
  })

  it.each([
    ['set-field', 'store/set-field', { component: K, field: OWNER, value: E }],
    ['write-fields', 'store/write-fields', { writes: [set(K, OWNER, E), set(K, SIZE, 3)] }],
  ])('makes one call for a %s of a reference field', (_name, type, payload) => {
    const store = createStore({ model: model() })
    vi.mocked(validateModel).mockClear()
    apply(store, type, payload)
    expect(validateModel).toHaveBeenCalledTimes(1)
  })

  it('makes no call for a rename of an asset with a Name value', () => {
    const store = createStore({ model: model() })
    vi.mocked(validateModel).mockClear()
    const next = apply(store, 'store/set-asset-name', { asset: A, name: 'Gold ring' })
    expect(validateModel).toHaveBeenCalledTimes(0)
    expect(next.assets[0]?.components[0]?.fields[NAME]).toBe('Gold ring')
  })

  it('makes no call for a clear of an asset with a Name value', () => {
    const store = createStore({ model: model() })
    vi.mocked(validateModel).mockClear()
    const next = apply(store, 'store/set-asset-name', { asset: A, name: '  ' })
    expect(validateModel).toHaveBeenCalledTimes(0)
    expect(next.assets[0]?.components[0]?.fields[NAME]).toBeUndefined()
  })

  it('makes one call for a set-asset-name that adds the type Name and a component', () => {
    const store = createStore({ model: model() })
    const bare = { ...store.initial, assets: [{ id: A, enabled: true, components: [] }] }
    vi.mocked(validateModel).mockClear()
    const ids = {
      componentType: 'ct_10000000-0000-4000-8000-0000000000e1',
      field: 'fld_10000000-0000-4000-8000-0000000000e2',
      component: 'c_10000000-0000-4000-8000-0000000000e3',
    }
    const next = store.apply(
      bare,
      { seq: 1, source: 'test', type: 'store/set-asset-name', payload: { asset: A, name: 'Gold ring', ids } },
      { read: () => ({}) },
    )
    expect(validateModel).toHaveBeenCalledTimes(1)
    expect(next.assets[0]?.components).toHaveLength(1)
  })
})

describe('the checks of the byte index for a list', () => {
  const start = () => createStore({ model: model(), byteIndex: 'bytes' })
  const joined = { bytes: {} }

  it('checks one time for a list of scalar writes', () => {
    const store = start()
    apply(store, 'store/write-fields', { writes: [set(K, SIZE, 3), clear(K, LIT), set(KA, NAME, 'z')] }, joined)
    expect(bytesProblems).toHaveBeenCalledTimes(1)
  })

  it('checks after each write for a list with a write that is not scalar', () => {
    const store = start()
    apply(store, 'store/write-fields', { writes: [set(K, SIZE, 3), set(K, OWNER, E), set(K, SIZE, 4)] }, joined)
    expect(bytesProblems).toHaveBeenCalledTimes(3)
  })

  const HASH = `sha256-${'2'.repeat(64)}`
  const OTHER = 'fld_10000000-0000-4000-8000-000000000005'

  it.each([
    ['reference', E],
    ['reference-list', [E]],
    ['bytes', HASH],
    ['asset', A],
    ['asset-list', [A]],
    ['image-list', [{ image: HASH, notes: {} }]],
    ['component', KA],
  ] as const)('checks after each write for a list with a clear of a field of the type %s', (type, value) => {
    const typed = model()
    typed.definitions[0]?.fields.push({ id: OTHER, label: 'other', type, ...(type === 'bytes' && { accept: ['*/*'] }) })
    Object.assign(typed.entities[0]?.components[0]?.fields ?? {}, { [OTHER]: value })
    const store = createStore({ model: typed, byteIndex: 'bytes' })
    const index = { bytes: { [HASH]: { mediaType: 'image/png', size: 1 } } }
    apply(store, 'store/write-fields', { writes: [clear(K, OTHER), set(K, SIZE, 3)] }, index)
    expect(bytesProblems).toHaveBeenCalledTimes(2)
  })
})
