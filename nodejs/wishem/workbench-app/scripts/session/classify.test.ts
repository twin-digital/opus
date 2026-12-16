import { createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Model, NewAsset } from '@thrashplay/wishem-core'
import type { Input, JoinedState, RecordedInput } from '@thrashplay/wishem-hub'
import type { Action } from '@thrashplay/wishem-host-nodejs/session-log'
import { describe, expect, it } from 'vitest'
import { classifyInput } from './classify.js'
import type { SourceRoles } from './classify.js'

const uid = (prefix: string, n: number): string => `${prefix}_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const CT_GENERATION = uid('ct', 1)
const CT_PICKER = uid('ct', 2)
const CT_PLAIN = uid('ct', 3)
const F_PROMPT = uid('fld', 1)
const F_PICKED = uid('fld', 2)
const F_NOTE = uid('fld', 3)
const CT_PICTURE = uid('ct', 4)
const F_BYTES = uid('fld', 4)
const HASH_A = `sha256-${'a'.repeat(64)}`
const HASH_B = `sha256-${'b'.repeat(64)}`

/**
 * The asset and the component of the candidate, the plain asset, and the generator `n`.
 */
const candidateId = (n: number): string => uid('a', 100 + n)
const plainId = (n: number): string => uid('a', 200 + n)
const generatorAsset = (n: number): string => uid('a', 300 + n)
const generatorComponent = (n: number): string => uid('c', 300 + n)
const plainComponent = (n: number): string => uid('c', 200 + n)

const PAGE = 'page-0123456789abcdef-input'
const STORAGE = 'product-files'
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const SCRIPT = 'update'
const TASKS = 'tasks'

const roles: SourceRoles = {
  isPage: (source) => source === PAGE,
  isProductStorage: (source) => source === STORAGE,
  isAgent: (source) => source === WISH || source === 'agent-runner',
}

const workbench = storeInputs('store')
const product = storeInputs('product')

const model = (assets: NewAsset[] = []): Model => ({
  definitions: [
    {
      id: CT_GENERATION,
      label: 'Generation',
      fields: [{ id: F_PROMPT, label: 'Prompt', type: 'string' }],
    },
    {
      id: CT_PICKER,
      label: 'Picker',
      fields: [{ id: F_PICKED, label: 'Picked', type: 'asset' }],
    },
    { id: CT_PLAIN, label: 'Plain', fields: [{ id: F_NOTE, label: 'Note', type: 'string' }] },
    {
      id: CT_PICTURE,
      label: 'Picture',
      fields: [{ id: F_BYTES, label: 'bytes', type: 'bytes', accept: ['image/png'] }],
    },
  ],
  entities: [],
  assets: assets.map((asset) => ({
    ...asset,
    enabled: asset.enabled ?? true,
    components: asset.components.map((component) => ({ enabled: true, ...component })),
  })),
})

const candidate = (n: number): NewAsset => ({
  id: candidateId(n),
  components: [{ id: uid('c', 100 + n), type: CT_GENERATION, fields: { [F_PROMPT]: 'red' } }],
})

const plain = (n: number): NewAsset => ({
  id: plainId(n),
  components: [{ id: plainComponent(n), type: CT_PLAIN, fields: { [F_NOTE]: 'x' } }],
})

const pictureId = (n: number): string => uid('a', 400 + n)
const pictureComponent = (n: number): string => uid('c', 400 + n)

const picture = (n: number, hash: string): NewAsset => ({
  id: pictureId(n),
  components: [{ id: pictureComponent(n), type: CT_PICTURE, fields: { [F_BYTES]: hash } }],
})

const generator = (n: number, picked: string): NewAsset => ({
  id: generatorAsset(n),
  components: [{ id: generatorComponent(n), type: CT_PICKER, fields: { [F_PICKED]: picked } }],
})

const state = (store: Model, productModel: Model = model()): JoinedState => ({ store, product: productModel })

/**
 * Applies the inputs of one store to a model, in order.
 */
const applied = (id: 'store' | 'product', start: Model, inputs: readonly Input[]): Model => {
  const subsystem = createStore({ id, model: start })
  return inputs.reduce<Model>(
    (part, input) =>
      subsystem.apply(part, { seq: 1, source: 'x', type: input.type, payload: input.payload }, { read: () => ({}) }),
    start,
  )
}

const recorded = (source: string, type: string, payload: unknown = {}): RecordedInput =>
  Object.freeze({ seq: 7, source, type, payload })

const classify = (
  input: RecordedInput,
  before: JoinedState,
  after: JoinedState,
  earlier: readonly Action[] = [],
): readonly Action[] => classifyInput(input, before, after, earlier, roles)

/**
 * The states before and after the inputs on the workbench store.
 */
const workbenchStep = (start: Model, inputs: readonly Input[]) => ({
  before: state(start),
  after: state(applied('store', start, inputs)),
})

/**
 * The states before and after the inputs on the product store.
 */
const productStep = (start: Model, inputs: readonly Input[]) => ({
  before: state(model(), start),
  after: state(model(), applied('product', start, inputs)),
})

describe('classifyInput', () => {
  it('gives nothing for a rewind', () => {
    const before = state(model(), model([plain(1)]))
    expect(classify(recorded('hub', 'hub/rewind', { to: 3 }), before, state(model()))).toEqual([])
  })

  it('gives a wish with its ID for agent/wish', () => {
    const s = state(model())
    expect(classify(recorded(PAGE, 'agent/wish', { wish: WISH, text: 'a hat' }), s, s)).toEqual([
      { kind: 'wish', seq: 7, wish: WISH },
    ])
  })

  it('gives an undo for agent/undo', () => {
    const s = state(model())
    expect(classify(recorded(PAGE, 'agent/undo', { includeLater: [] }), s, s)).toEqual([{ kind: 'undo', seq: 7 }])
  })

  it('gives nothing for agent/report', () => {
    const s = state(model())
    expect(classify(recorded('agent', 'agent/report', { wish: WISH }), s, s)).toEqual([])
  })

  it('gives nothing for an add-asset from the agent', () => {
    const input = workbench.addAsset(candidate(1))
    const { before, after } = workbenchStep(model(), [input])
    expect(classify(recorded(WISH, input.type, input.payload), before, after)).toEqual([])
  })

  it('gives one generation with the count of the candidates and no select', () => {
    const { before, after } = workbenchStep(model([candidate(0), generator(1, candidateId(0))]), [
      workbench.addAsset(candidate(1)),
      workbench.addAsset(candidate(2)),
      workbench.setField({ component: generatorComponent(1), field: F_PICKED, value: candidateId(2) }),
    ])
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 3, result: {} })
    expect(classify(input, before, after)).toEqual([
      { kind: 'generation', seq: 7, generator: generatorComponent(1), images: 2 },
    ])
  })

  it('gives a regeneration for the same generator again', () => {
    const { before, after } = workbenchStep(model([generator(1, candidateId(1)), candidate(1)]), [
      workbench.addAsset(candidate(2)),
    ])
    const earlier: Action[] = [{ kind: 'generation', seq: 3, generator: generatorComponent(1), images: 2 }]
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 5 })
    expect(classify(input, before, after, earlier)).toEqual([
      { kind: 'regeneration', seq: 7, generator: generatorComponent(1), images: 1 },
    ])
  })

  it('gives a generation for a generator that has no earlier line', () => {
    const { before, after } = workbenchStep(model(), [workbench.addAsset(candidate(1))])
    const earlier: Action[] = [{ kind: 'generation', seq: 3, generator: generatorComponent(2), images: 2 }]
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 5 })
    expect(classify(input, before, after, earlier)).toEqual([
      { kind: 'generation', seq: 7, generator: generatorComponent(1), images: 1 },
    ])
  })

  it('gives nothing for a task result with an error', () => {
    const { before, after } = workbenchStep(model(), [workbench.addAsset(candidate(1))])
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 3, error: 'no key' })
    expect(classify(input, before, after)).toEqual([])
  })

  it('gives nothing for a task result with no candidate', () => {
    const { before, after } = workbenchStep(model(), [workbench.addAsset(plain(1))])
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 3 })
    expect(classify(input, before, after)).toEqual([])
  })

  it('gives an import for an add-asset of a product asset from the page', () => {
    const input = product.addAsset(plain(1))
    const { before, after } = productStep(model(), [input])
    expect(classify(recorded(PAGE, 'product/add-asset', input.payload), before, after)).toEqual([
      { kind: 'import', seq: 7, asset: plainId(1) },
    ])
  })

  it('gives an asset-change for a rename of a product asset from the page', () => {
    const input = product.setAssetEnabled({ asset: plainId(1), enabled: false })
    const { before, after } = productStep(model([plain(1)]), [input])
    expect(classify(recorded(PAGE, 'product/set-asset-enabled', input.payload), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: plainId(1), input: 'product/set-asset-enabled', by: 'page' },
    ])
  })

  it('gives an asset-change for a change of the bytes from the product storage', () => {
    const input = product.setField({ component: plainComponent(1), field: F_NOTE, value: 'y' })
    const { before, after } = productStep(model([plain(1)]), [input])
    expect(classify(recorded(STORAGE, 'product/set-field', input.payload), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: plainId(1), input: 'product/set-field', by: 'storage' },
    ])
  })

  it('gives an asset-change with the source script for a change of a product asset from a script', () => {
    const input = product.setField({ component: plainComponent(1), field: F_NOTE, value: 'y' })
    const { before, after } = productStep(model([plain(1)]), [input])
    expect(classify(recorded(SCRIPT, 'update/send', input.payload), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: plainId(1), input: 'update/send', by: 'script' },
    ])
  })

  it('gives an asset-change with the source task for a change of a product asset from a task result', () => {
    const input = product.setField({ component: plainComponent(1), field: F_NOTE, value: 'y' })
    const { before, after } = productStep(model([plain(1)]), [input])
    expect(classify(recorded(TASKS, 'tasks/result', { component: 'c', seq: 1 }), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: plainId(1), input: 'tasks/result', by: 'task' },
    ])
  })

  it('gives a picture with the source agent and the wish for a hash that an agent call adds', () => {
    const input = product.addAsset(picture(1, HASH_A))
    const { before, after } = productStep(model(), [input])
    expect(classify(recorded(WISH, 'product/add-asset', input.payload), before, after)).toEqual([
      { kind: 'picture', seq: 7, store: 'product', asset: pictureId(1), hash: HASH_A, by: 'agent', wish: WISH },
    ])
  })

  it('gives a picture with the source script for a new hash from a script', () => {
    const input = product.setField({ component: pictureComponent(1), field: F_BYTES, value: HASH_B })
    const { before, after } = productStep(model([picture(1, HASH_A)]), [input])
    expect(classify(recorded(SCRIPT, 'update/send', {}), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: pictureId(1), input: 'update/send', by: 'script' },
      { kind: 'picture', seq: 7, store: 'product', asset: pictureId(1), hash: HASH_B, by: 'script' },
    ])
  })

  it('gives a picture with the source task and the candidate for a select step of a task', () => {
    const candidate = picture(2, HASH_B)
    const input = product.setField({ component: pictureComponent(1), field: F_BYTES, value: HASH_B })
    const before = state(model([candidate]), model([picture(1, HASH_A)]))
    const after = state(model([candidate]), applied('product', model([picture(1, HASH_A)]), [input]))
    expect(classify(recorded(TASKS, 'tasks/result', { component: 'c', seq: 1 }), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: pictureId(1), input: 'tasks/result', by: 'task' },
      { kind: 'picture', seq: 7, store: 'product', asset: pictureId(1), hash: HASH_B, by: 'task', from: pictureId(2) },
    ])
  })

  it('gives the generation and the pictures of its candidates', () => {
    const candidateWithBytes: NewAsset = {
      ...candidate(1),
      components: [...candidate(1).components, ...picture(1, HASH_A).components],
    }
    const { before, after } = workbenchStep(model(), [workbench.addAsset(candidateWithBytes)])
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 3 })
    expect(classify(input, before, after)).toEqual([
      { kind: 'generation', seq: 7, generator: generatorComponent(1), images: 1 },
      { kind: 'picture', seq: 7, store: 'workbench', asset: candidateId(1), hash: HASH_A, by: 'task' },
    ])
  })

  it('gives an asset-change for a generation that also changes a product asset', () => {
    const withBytes = (n: number, hash: string): NewAsset => ({
      ...candidate(n),
      components: [...candidate(n).components, ...picture(n + 10, hash).components],
    })
    const productInput = product.setField({ component: pictureComponent(1), field: F_BYTES, value: HASH_B })
    const before = state(model(), model([picture(1, HASH_A)]))
    const after = state(
      applied('store', model(), [workbench.addAsset(withBytes(1, HASH_B))]),
      applied('product', model([picture(1, HASH_A)]), [productInput]),
    )
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 3 })
    expect(classify(input, before, after).map((action) => action.kind)).toEqual([
      'generation',
      'asset-change',
      'picture',
      'picture',
    ])
  })

  it('gives one generation and the pictures, and no select, for a script that makes a generation', () => {
    const withBytes = (n: number, hash: string): NewAsset => ({
      ...candidate(n),
      components: [...candidate(n).components, ...picture(n + 10, hash).components],
    })
    const { before, after } = workbenchStep(model([candidate(0), generator(1, candidateId(0))]), [
      workbench.addAsset(withBytes(1, HASH_A)),
      workbench.addAsset(withBytes(2, HASH_B)),
      workbench.setField({ component: generatorComponent(1), field: F_PICKED, value: candidateId(2) }),
    ])
    const input = recorded(SCRIPT, 'update/send', {})
    const actions = classify(input, before, after)
    expect(actions.filter((action) => action.kind === 'select')).toEqual([])
    expect(actions.map((action) => [action.kind, 'by' in action ? action.by : undefined])).toEqual([
      ['generation', undefined],
      ['picture', 'script'],
      ['picture', 'script'],
    ])
    expect(actions[0]).toEqual({ kind: 'generation', seq: 7, generator: 'update/send', images: 2 })
  })

  it('gives a picture with the source page for an import of an image', () => {
    const input = product.addAsset(picture(1, HASH_A))
    const { before, after } = productStep(model(), [input])
    expect(classify(recorded(PAGE, 'product/add-asset', input.payload), before, after)).toEqual([
      { kind: 'import', seq: 7, asset: pictureId(1) },
      { kind: 'picture', seq: 7, store: 'product', asset: pictureId(1), hash: HASH_A, by: 'page' },
    ])
  })

  it('gives a picture with the source page for a new hash from the page', () => {
    const input = product.setField({ component: pictureComponent(1), field: F_BYTES, value: HASH_B })
    const { before, after } = productStep(model([picture(1, HASH_A)]), [input])
    expect(classify(recorded(PAGE, 'product/set-field', input.payload), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: pictureId(1), input: 'product/set-field', by: 'page' },
      { kind: 'picture', seq: 7, store: 'product', asset: pictureId(1), hash: HASH_B, by: 'page' },
    ])
  })

  it('gives no picture when the hash stays', () => {
    const input = product.setAssetEnabled({ asset: pictureId(1), enabled: false })
    const { before, after } = productStep(model([picture(1, HASH_A)]), [input])
    expect(classify(recorded(PAGE, 'product/set-asset-enabled', input.payload), before, after)).toEqual([
      { kind: 'asset-change', seq: 7, asset: pictureId(1), input: 'product/set-asset-enabled', by: 'page' },
    ])
  })

  it('gives a picture with the source task for each candidate of a generation in the workbench', () => {
    const { before, after } = workbenchStep(model(), [workbench.addAsset(picture(1, HASH_A))])
    const input = recorded(TASKS, 'tasks/result', { component: generatorComponent(1), seq: 3 })
    expect(classify(input, before, after)).toEqual([
      { kind: 'picture', seq: 7, store: 'workbench', asset: pictureId(1), hash: HASH_A, by: 'task' },
    ])
  })

  it('gives a select for a pick of an earlier candidate from the page', () => {
    const input = workbench.setField({ component: generatorComponent(1), field: F_PICKED, value: candidateId(1) })
    const { before, after } = workbenchStep(model([candidate(1), candidate(2), generator(1, candidateId(2))]), [input])
    expect(classify(recorded(PAGE, 'store/set-field', input.payload), before, after)).toEqual([
      { kind: 'select', seq: 7, asset: candidateId(1) },
    ])
  })

  it('gives a select for a pick from a script source', () => {
    const input = workbench.setField({ component: generatorComponent(1), field: F_PICKED, value: candidateId(1) })
    const { before, after } = workbenchStep(model([candidate(1), candidate(2), generator(1, candidateId(2))]), [input])
    expect(classify(recorded('update/script-1', 'store/set-field', input.payload), before, after)).toEqual([
      { kind: 'select', seq: 7, asset: candidateId(1) },
    ])
  })

  it('gives a select for a pick on a component of an entity', () => {
    const entityOf = (picked: string): Model => ({
      ...model([candidate(1), candidate(2)]),
      entities: [
        {
          id: uid('e', 1),
          enabled: true,
          components: [{ id: generatorComponent(1), type: CT_PICKER, enabled: true, fields: { [F_PICKED]: picked } }],
        },
      ],
    })
    const input = workbench.setField({ component: generatorComponent(1), field: F_PICKED, value: candidateId(1) })
    expect(
      classify(
        recorded(PAGE, 'store/set-field', input.payload),
        state(entityOf(candidateId(2))),
        state(entityOf(candidateId(1))),
      ),
    ).toEqual([{ kind: 'select', seq: 7, asset: candidateId(1) }])
  })

  it('gives no select for an asset field set to an asset with no Generation component', () => {
    const input = workbench.setField({ component: generatorComponent(1), field: F_PICKED, value: plainId(1) })
    const { before, after } = workbenchStep(model([plain(1), plain(2), generator(1, plainId(2))]), [input])
    expect(classify(recorded(PAGE, 'store/set-field', input.payload), before, after)).toEqual([])
  })
})
