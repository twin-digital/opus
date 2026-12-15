import {
  createStore,
  nameOf,
  newPropMap,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import type { StageSidecar } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import {
  actions,
  builtInDefinitions,
  garbagePlan,
  componentMark,
  FILE_TYPE,
  PIPELINE_TYPE,
  readPipeline,
  readPipelines,
  stageTypesOf,
  type NewId,
  type PipelineState,
  type Plan,
  type StageType,
} from './index.js'

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`
const IMAGE_TYPE = `ct_${uuid(1)}`
const SOUND_TYPE = `ct_${uuid(2)}`
const FLIP_TYPE = `ct_${uuid(3)}`
const GENERATE_TYPE = `ct_${uuid(4)}`
const NAME_TYPE = `ct_${uuid(5)}`
const OTHER_TYPE = `ct_${uuid(6)}`

const SHIP = `a_${uuid(10)}`
const ROCK = `a_${uuid(11)}`
const BOOM = `a_${uuid(12)}`
const SHIP_IMAGE = `c_${uuid(20)}`
const ROCK_IMAGE = `c_${uuid(21)}`
const PIPELINE = `e_${uuid(30)}`
const FILE = `c_${uuid(40)}`
const FLIP = `c_${uuid(41)}`
const GENERATE = `c_${uuid(42)}`
const RESULT = `c_${uuid(43)}`
const OTHER = `c_${uuid(44)}`

const hash = (letter: string) => `sha256-${letter.repeat(64)}`
const H1 = hash('1')
const H2 = hash('2')

let fieldNumber = 100
const field = (label: string, type: ComponentTypeDefinition['fields'][number]['type'], accept?: string[]) => ({
  id: `fld_${uuid(fieldNumber++)}`,
  label,
  type,
  ...(accept === undefined ? {} : { accept }),
})

const IMAGE: ComponentTypeDefinition = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [field('bytes', 'bytes', ['image/*']), field('width', 'number'), field('height', 'number')],
}
const SOUND: ComponentTypeDefinition = { id: SOUND_TYPE, label: 'Sound', fields: [field('title', 'string')] }
const NAME: ComponentTypeDefinition = { id: NAME_TYPE, label: 'Name', fields: [field('Name', 'string')] }

const standard = () => [
  field('name', 'string'),
  field('input', 'image-list'),
  field('output', 'image-list'),
  field('runs', 'image-list'),
  field('run', 'number'),
  field('made', 'string'),
  field('taken', 'image-list'),
  field('problem', 'string'),
  field('spent', 'number'),
]
const FLIP_DEFINITION: ComponentTypeDefinition = {
  id: FLIP_TYPE,
  label: 'Flip',
  fields: [...standard(), field('axis', 'string')],
}
const GENERATE_DEFINITION: ComponentTypeDefinition = {
  id: GENERATE_TYPE,
  label: 'Generate',
  fields: [...standard(), field('prompt', 'string'), field('references', 'image-list')],
}
const OTHER_DEFINITION: ComponentTypeDefinition = { id: OTHER_TYPE, label: 'Note', fields: [field('text', 'string')] }

const workbenchDefinitions = [...builtInDefinitions, FLIP_DEFINITION, GENERATE_DEFINITION, OTHER_DEFINITION]

const stageType = (componentType: Id, stage: StageSidecar, cost = false): StageType => {
  const definition = workbenchDefinitions.find(({ id }) => id === componentType) as ComponentTypeDefinition
  const { props } = newPropMap(definition)
  return {
    componentType,
    label: definition.label,
    builtIn: false,
    stage,
    props,
    cost,
    code: `fnv1a64-${componentType}`,
    offered: true,
  }
}

const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, {}),
  stageType(PIPELINE_TYPE, { state: ['pushed', 'hold'] }),
  stageType(FLIP_TYPE, { each: true }),
  stageType(GENERATE_TYPE, { references: ['references'] }, true),
]

const typeOf = (componentType: Id) => stageTypes.find((type) => type.componentType === componentType) as StageType

const fieldsOf = (componentType: Id, values: Readonly<Record<string, FieldValue>>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [typeOf(componentType).props[name], value]))

const stageComponent = (type: Id, id: Id, values: Readonly<Record<string, FieldValue>>): Component => ({
  id,
  type,
  enabled: true,
  fields: fieldsOf(type, values),
})

const file = (values: Record<string, FieldValue> = {}) =>
  stageComponent(FILE_TYPE, FILE, { name: 'File', file: H1, ...values })
const flip = (values: Record<string, FieldValue> = {}) => stageComponent(FLIP_TYPE, FLIP, { name: 'Flip', ...values })
const generate = (values: Record<string, FieldValue> = {}) =>
  stageComponent(GENERATE_TYPE, GENERATE, { name: 'Generate', ...values })
const result = (values: Record<string, FieldValue> = {}) =>
  stageComponent(PIPELINE_TYPE, RESULT, { name: 'Result', target: SHIP_IMAGE, stages: [FILE], ...values })
const note: Component = { id: OTHER, type: OTHER_TYPE, enabled: true, fields: {} }

const imageValues = (values: { bytes?: string; width?: number; height?: number }) =>
  Object.fromEntries(
    Object.entries(values).map(([label, value]) => [
      (IMAGE.fields.find((candidate) => candidate.label === label) as ComponentTypeDefinition['fields'][number]).id,
      value,
    ]),
  )

const asset = (id: Id, component: Id, values: { bytes?: string; width?: number; height?: number } = {}) => ({
  id,
  enabled: true,
  components: [{ id: component, type: IMAGE_TYPE, enabled: true, fields: imageValues(values) }],
})

const sound = {
  id: BOOM,
  enabled: true,
  components: [{ id: `c_${uuid(22)}`, type: SOUND_TYPE, enabled: true, fields: {} }],
}

interface World {
  product?: Model['assets']
  stages?: Component[]
  definitions?: readonly ComponentTypeDefinition[]
  tasks?: unknown
}

/**
 * The state of a product and a workbench with real stores, and a `run` that applies a plan to them.
 */
const world = ({
  product = [asset(SHIP, SHIP_IMAGE, { bytes: H1 }), sound],
  stages = [file(), result()],
  definitions = [IMAGE, SOUND],
  tasks = {},
}: World = {}) => {
  const stores = {
    product: createStore({
      id: 'product',
      model: { definitions: [...definitions], entities: [], assets: product },
    }),
    store: createStore({
      model: {
        definitions: workbenchDefinitions,
        entities: stages.length === 0 ? [] : [{ id: PIPELINE, enabled: true, components: stages }],
        assets: [],
      },
    }),
  }
  const parts = { product: stores.product.initial, store: stores.store.initial }
  const state = (): PipelineState => ({
    product: parts.product,
    workbench: parts.store,
    tasks,
    digest: 'd1',
    files: {},
    stageTypes,
  })
  let seq = 0
  const apply = (plan: Plan) => {
    expect(plan).toMatchObject({ ok: true })
    for (const input of (plan as Extract<Plan, { ok: true }>).inputs) {
      const key = input.type.startsWith('product/') ? 'product' : 'store'
      seq += 1
      parts[key] = stores[key].apply(
        parts[key],
        { ...input, seq, source: 'test' } as Parameters<(typeof stores)['store']['apply']>[1],
        {} as Parameters<(typeof stores)['store']['apply']>[2],
      )
    }
  }
  return { state, apply, parts }
}

const ids = (): NewId => {
  let number = 900
  const prefixes = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' }
  return (kind) => `${prefixes[kind]}_${uuid(number++)}`
}

const view = (state: PipelineState, id: Id = SHIP) => {
  const found = readPipeline(state, id)
  expect(found).toBeDefined()
  return found as NonNullable<typeof found>
}

const names = (state: PipelineState) => view(state).stages.map((stage) => stage.name)
const listOf = (state: PipelineState) => values(state, RESULT).stages
const componentIds = (state: PipelineState) =>
  state.workbench.entities.flatMap((entity) => entity.components).map((component) => component.id)

/**
 * The component as its last successful run left it: not out of date.
 */
const made = (component: Component): Component => ({
  ...component,
  fields: {
    ...component.fields,
    ...fieldsOf(component.type, { made: componentMark(component, typeOf(component.type)) }),
  },
})

const withValues = (component: Component, changed: Readonly<Record<string, FieldValue>>): Component => ({
  ...component,
  fields: { ...component.fields, ...fieldsOf(component.type, changed) },
})

const inputsOf = (plan: Plan) => {
  expect(plan).toMatchObject({ ok: true })
  return (plan as Extract<Plan, { ok: true }>).inputs
}

const refusal = (problem: string) => ({ ok: false, problem })

const values = (state: PipelineState, component: Id) => {
  const found = state.workbench.entities.flatMap((entity) => entity.components).find(({ id }) => id === component)
  expect(found).toBeDefined()
  const held = found as Component
  return Object.fromEntries(Object.entries(typeOf(held.type).props).map(([name, id]) => [name, held.fields[id]]))
}

const item = (image: string, run = 1, number = 1) => ({ image, notes: { run, number } })
const picked = (held: { image: string; notes: Record<string, string | number | boolean> }) => ({
  ...held,
  notes: { ...held.notes, picked: true },
})

describe('an action gives a plan and sends nothing', () => {
  it('changes no store before the plan is applied', () => {
    const { state, parts } = world()
    const before = { ...parts }

    actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, ids())
    actions.setResult(state(), { asset: SHIP, width: 8, height: 8 })

    expect(parts).toEqual(before)
  })

  it.each([
    ['an asset that is not an image asset', BOOM],
    ['an asset that is not there', `a_${uuid(99)}`],
    ['an image asset with no pipeline', ROCK],
  ])('refuses a stage action on %s', (_, id) => {
    const { state } = world({ product: [asset(SHIP, SHIP_IMAGE), asset(ROCK, ROCK_IMAGE), sound] })

    expect(actions.addStage(state(), { asset: id, type: FLIP_TYPE }, ids())).toEqual(
      refusal('The asset has no picture.'),
    )
    expect(actions.stopStage(state(), { asset: id })).toEqual(refusal('The asset has no picture.'))
    expect(actions.setResult(state(), { asset: id, width: 8, height: 8 })).toEqual(refusal('The asset has no picture.'))
    expect(actions.keepOutput(state(), { asset: id, stage: 'File' })).toEqual(refusal('The asset has no picture.'))
  })
})

describe('newImageAsset makes an asset and its pipeline', () => {
  const only = (state: PipelineState) =>
    readPipelines(state).filter((pipeline) => pipeline.asset !== SHIP) as ReturnType<typeof readPipelines>

  it('makes an empty image asset with a pipeline component and no stage', () => {
    const { state, apply } = world()
    const plan = actions.newImageAsset(state(), { source: 'empty' }, ids())
    apply(plan)

    const [pipeline] = only(state())
    expect(plan).toMatchObject({ copy: [], made: { asset: pipeline.asset, entity: pipeline.entity } })
    expect(pipeline.stages).toEqual([])
    expect(values(state(), pipeline.result.component)).toMatchObject({
      name: 'Result',
      target: pipeline.target,
      stages: [],
    })
    expect(state().product.assets.at(-1)?.components).toEqual([
      { id: pipeline.target, type: IMAGE_TYPE, enabled: true, fields: {} },
    ])
  })

  it('makes an asset from a file with a File stage and a pipeline component, and copies the file', () => {
    const { state, apply } = world()
    const plan = actions.newImageAsset(state(), { source: 'file', file: H2 }, ids())
    apply(plan)

    const [pipeline] = only(state())
    expect(plan).toMatchObject({ copy: [H2] })
    expect(pipeline.stages.map((stage) => stage.name)).toEqual(['File'])
    expect(pipeline.stages[0].settings).toMatchObject([{ name: 'file', value: H2 }])
    expect(values(state(), pipeline.result.component)).toMatchObject({
      target: pipeline.target,
      stages: [pipeline.stages[0].component],
    })
    expect(pipeline.active).toBeUndefined()
  })

  it('adds the pipeline before the asset, so that no asset is there with no pipeline', () => {
    const { state } = world()

    const plan = actions.newImageAsset(state(), { source: 'empty' }, ids())

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/add-entity', 'product/add-asset'])
  })

  it.each(['empty', 'file'] as const)(
    'writes the size of the arguments into the pipeline component, with the source %s',
    (source) => {
      const { state, apply } = world()

      apply(actions.newImageAsset(state(), { source, file: H2, width: 16, height: 1024 }, ids()))

      const [pipeline] = only(state())
      expect(values(state(), pipeline.result.component)).toMatchObject({ width: 16, height: 1024 })
      expect(pipeline.size).toEqual({ width: 16, height: 1024 })
      expect(state().product.assets.at(-1)?.components[0].fields).toEqual({})
    },
  )

  it.each([
    ['only a width', { width: 8 }],
    ['only a height', { height: 8 }],
    ['a width of 0', { width: 0, height: 8 }],
    ['a height of 1025', { width: 8, height: 1025 }],
    ['a width that is not an integer', { width: 1.5, height: 8 }],
  ])('refuses %s', (_, size) => {
    const { state } = world()

    expect(actions.newImageAsset(state(), { source: 'empty', ...size }, ids())).toEqual(
      refusal('The size is not from 1 to 1024 pixels.'),
    )
  })

  it('has no file for the source file', () => {
    const { state } = world()

    expect(actions.newImageAsset(state(), { source: 'file' }, ids())).toEqual(refusal('The source file needs a file.'))
  })

  it('refuses a product with no image type', () => {
    const { state } = world({ product: [sound], stages: [], definitions: [SOUND] })

    expect(actions.newImageAsset(state(), { source: 'empty' }, ids())).toEqual(
      refusal('The product has no image type: a component type with the fields bytes, width, and height.'),
    )
  })

  const nameComponents = (state: PipelineState) => state.product.assets.at(-1)?.components ?? []

  it('gives the name to a component of the type Name', () => {
    const { state, apply } = world({ definitions: [IMAGE, SOUND, NAME] })

    apply(actions.newImageAsset(state(), { source: 'empty', name: ' rock ' }, ids()))

    expect(nameComponents(state()).map((component) => [component.type, component.fields])).toEqual([
      [IMAGE_TYPE, {}],
      [NAME_TYPE, { [NAME.fields[0].id]: 'rock' }],
    ])
  })

  it('gives the name to a Name field of the image type', () => {
    const own = field('Name', 'string')
    const { state, apply } = world({ definitions: [{ ...IMAGE, fields: [...IMAGE.fields, own] }, SOUND, NAME] })

    apply(actions.newImageAsset(state(), { source: 'empty', name: 'rock' }, ids()))

    expect(nameComponents(state()).map((component) => component.fields)).toEqual([{ [own.id]: 'rock' }])
  })

  it('gives no name for a blank name', () => {
    const { state, apply } = world()

    const plan = actions.newImageAsset(state(), { source: 'empty', name: '  ' }, ids())
    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/add-entity', 'product/add-asset'])
    expect(nameComponents(state())).toHaveLength(1)
  })

  it('gives a name on a new project', () => {
    const position: ComponentTypeDefinition = { id: OTHER_TYPE, label: 'Position', fields: [field('x', 'number')] }
    const { state, apply } = world({ definitions: [IMAGE, position], product: [], stages: [] })
    const plan = actions.newImageAsset(state(), { source: 'empty', name: ' hero ' }, ids())

    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual([
      'store/add-entity',
      'product/add-asset',
      'product/set-asset-name',
    ])
    const [made] = state().product.assets
    expect(nameOf(made, state().product.definitions)).toBe('hero')
  })

  it('refuses a name before each input when the type Name has no field Name', () => {
    const { state } = world({ definitions: [IMAGE, SOUND, { ...NAME, fields: [field('title', 'string')] }] })

    expect(actions.newImageAsset(state(), { source: 'empty', name: 'rock' }, ids())).toEqual(
      refusal('The component type Name has no field Name.'),
    )
  })
})

describe('adopt gives the inputs of the rule R5', () => {
  const rock = (size: { width?: number; height?: number; bytes?: string }) =>
    world({ product: [asset(ROCK, ROCK_IMAGE, size)], stages: [] })

  it('gives a File stage and a pipeline component that hold the picture, with nothing out of date', () => {
    const { state, apply } = rock({ bytes: H1, width: 8, height: 4 })
    const plan = actions.adopt(state(), ROCK, ids())
    apply(plan)

    const pipeline = view(state(), ROCK)
    expect(plan).toMatchObject({ copy: [H1], made: { entity: pipeline.entity } })
    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/add-entity'])
    expect(pipeline).toMatchObject({ settled: true, active: H1, size: {} })
    expect(pipeline.stages.map((stage) => [stage.name, stage.outOfDate])).toEqual([['File', false]])
    expect(pipeline.result.outOfDate).toBe(false)
    expect(values(state(), pipeline.stages[0].component)).toMatchObject({
      file: H1,
      output: [item(H1)],
      runs: [item(H1)],
      run: 1,
      taken: [],
    })
    expect(values(state(), pipeline.result.component)).toEqual({
      name: 'Result',
      target: ROCK_IMAGE,
      stages: [pipeline.stages[0].component],
      input: [item(H1)],
      output: [item(H1)],
      runs: [item(H1)],
      run: 1,
      taken: [item(H1)],
      pushed: H1,
      made: expect.any(String) as string,
    })
    expect([pipeline.stages[0].output[0].label, pipeline.result.output[0].label]).toEqual(['File 1.1', 'Result 1.1'])
  })

  it('keeps the size of the asset of the product', () => {
    const { state, apply } = rock({ bytes: H1, width: 8, height: 4 })
    apply(actions.adopt(state(), ROCK, ids()))

    expect(state().product.assets[0].components[0].fields).toEqual(imageValues({ bytes: H1, width: 8, height: 4 }))
  })

  it('gives only the pipeline component for an asset with no picture', () => {
    const { state, apply } = rock({})
    const plan = actions.adopt(state(), ROCK, ids())
    apply(plan)

    expect(plan).toMatchObject({ copy: [] })
    expect(view(state(), ROCK).stages).toEqual([])
    expect(values(state(), view(state(), ROCK).result.component).stages).toEqual([])
    expect(view(state(), ROCK).result.outOfDate).toBe(true)
  })

  it('gives no input for an asset that has a pipeline', () => {
    const { state } = world()

    expect(actions.adopt(state(), SHIP, ids())).toEqual({ ok: true, copy: [], inputs: [], made: {} })
  })

  it('refuses an asset that is not an image asset', () => {
    const { state } = world()

    expect(actions.adopt(state(), BOOM, ids())).toEqual(refusal('The asset has no picture.'))
  })
})

describe('setResult writes the settings of the pipeline component', () => {
  const SIZE_PROBLEM = 'The size is not from 1 to 1024 pixels.'
  const sized = () => world({ stages: [file(), result({ width: 8, height: 8 })] })

  it('writes the size in one store input, and no input of the product', () => {
    const { state, apply } = world()
    const product = state().product
    const plan = actions.setResult(state(), { asset: SHIP, width: 8, height: 16 })
    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/write-fields'])
    expect(view(state()).size).toEqual({ width: 8, height: 16 })
    expect(state().product).toBe(product)
  })

  it('writes each argument in the one input', () => {
    const { state, apply } = world({ stages: [file(), result({ input: [item(H1), item(H2, 1, 2)] })] })
    const plan = actions.setResult(state(), { asset: SHIP, width: 8, height: 8, blank: '#00ff00', pick: H2 })
    apply(plan)

    expect(inputsOf(plan)).toHaveLength(1)
    expect(view(state())).toMatchObject({ size: { width: 8, height: 8 }, blank: '#00ff00', pick: H2 })
  })

  it('writes only the argument that the caller gives', () => {
    const { state, apply } = sized()

    apply(actions.setResult(state(), { asset: SHIP, blank: '#00ff00' }))

    expect(view(state())).toMatchObject({ size: { width: 8, height: 8 }, blank: '#00ff00' })
  })

  it('takes one value of a size when the pipeline has a size', () => {
    const { state, apply } = sized()

    apply(actions.setResult(state(), { asset: SHIP, width: 4 }))

    expect(view(state()).size).toEqual({ width: 4, height: 8 })
  })

  it('clears each value with null', () => {
    const { state, apply } = world({
      stages: [file(), result({ width: 8, height: 8, blank: '#00ff00', pick: H1 })],
    })

    apply(actions.setResult(state(), { asset: SHIP, width: null, height: null, blank: null, pick: null }))

    expect(view(state())).toMatchObject({ size: {}, blank: '#ff00ff' })
    expect(view(state())).not.toHaveProperty('pick')
  })

  it('gives no input with no argument', () => {
    const { state } = world()

    expect(inputsOf(actions.setResult(state(), { asset: SHIP }))).toEqual([])
  })

  it.each([
    [1, 1],
    [1024, 1024],
  ])('takes %i by %i', (width, height) => {
    const { state } = world()

    expect(actions.setResult(state(), { asset: SHIP, width, height })).toMatchObject({ ok: true })
  })

  it.each([
    [8, undefined],
    [undefined, 8],
    [8, null],
    [0, 8],
    [8, 1025],
    [8, 1.5],
    [-1, 8],
  ])('refuses the size %s by %s', (width, height) => {
    const { state } = world()

    expect(actions.setResult(state(), { asset: SHIP, width, height })).toEqual(refusal(SIZE_PROBLEM))
  })

  it('refuses to clear one value of a size', () => {
    const { state } = sized()

    expect(actions.setResult(state(), { asset: SHIP, width: null })).toEqual(refusal(SIZE_PROBLEM))
  })

  it.each(['green', '#00ff0', '00ff00', ''])('refuses the color "%s"', (blank) => {
    const { state } = world()

    expect(actions.setResult(state(), { asset: SHIP, blank })).toEqual(
      refusal('The color of the blank picture is not of the form #rrggbb.'),
    )
  })

  it('refuses a pick that is not an input of the pipeline component', () => {
    const { state } = world({ stages: [file(), result({ input: [item(H1)] })] })

    expect(actions.setResult(state(), { asset: SHIP, pick: H2 })).toEqual(
      refusal(`The picture ${H2} is not an input of the result.`),
    )
  })
})

describe('the actions of the stages: addStage', () => {
  it('adds a step at the end, out of date', () => {
    const { state, apply } = world()
    const plan = actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, ids())
    apply(plan)

    expect(names(state())).toEqual(['File', 'Flip'])
    expect(view(state()).stages[1]).toMatchObject({ outOfDate: true })
    expect(plan).toMatchObject({ made: { component: view(state()).stages[1].component }, copy: [] })
    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/add-component', 'store/write-fields'])
    expect(listOf(state())).toEqual([FILE, view(state()).stages[1].component])
  })

  it.each([
    [0, ['Flip', 'File']],
    [1, ['File', 'Flip']],
  ])('adds at position %i', (position, expected) => {
    const { state, apply } = world()

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position }, ids()))

    expect(names(state())).toEqual(expected)
  })

  it('adds a stage to a pipeline with no stage', () => {
    const { state, apply } = world({ stages: [result({ stages: [] })] })

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position: 0 }, ids()))

    expect(names(state())).toEqual(['Flip'])
  })

  const gone = `c_${uuid(99)}`

  it.each([
    [0, (added: Id) => [gone, added, FILE]],
    [1, (added: Id) => [gone, FILE, added]],
  ])('counts the position %i in stages, and keeps an item that is no stage in the list', (position, expected) => {
    const { state, apply } = world({ stages: [note, result({ stages: [gone, FILE] }), file()] })
    const plan = actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position }, ids())

    apply(plan)

    const added = (plan as Extract<Plan, { ok: true }>).made.component
    expect(listOf(state())).toEqual(expected(added))
    expect(componentIds(state())).toEqual([OTHER, RESULT, FILE, added])
  })

  it('gives a second stage of a type a different name', () => {
    const { state, apply } = world()
    const newId = ids()

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, newId))
    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, newId))
    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, newId))

    expect(names(state())).toEqual(['File', 'Flip', 'Flip 2', 'Flip 3'])
  })

  it('skips a name that a renamed stage has', () => {
    const { state, apply } = world({ stages: [file({ name: 'Flip' }), result()] })

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, ids()))

    expect(names(state())).toEqual(['Flip', 'Flip 2'])
  })

  it('does not give the name Result to a stage of a type with that label', () => {
    const { state, apply } = world()
    const relabeled = {
      ...state(),
      stageTypes: stageTypes.map((type) => (type.componentType === FLIP_TYPE ? { ...type, label: 'Result' } : type)),
    }

    apply(actions.addStage(relabeled, { asset: SHIP, type: FLIP_TYPE }, ids()))

    expect(names(state())).toEqual(['File', 'Result 2'])
  })

  it.each([2, 9, -1, 0.5])('refuses the position %s', (position) => {
    const { state } = world()

    expect(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position }, ids())).toEqual(
      refusal('The position is not from 0 to 1.'),
    )
  })

  it('refuses a type that is not a stage type', () => {
    const { state } = world()

    expect(actions.addStage(state(), { asset: SHIP, type: OTHER_TYPE }, ids())).toEqual(
      refusal(`"${OTHER_TYPE}" is not a stage type.`),
    )
  })

  it('refuses the type Pipeline', () => {
    const { state } = world()

    expect(actions.addStage(state(), { asset: SHIP, type: PIPELINE_TYPE }, ids())).toEqual(
      refusal('Pipeline is not a stage type.'),
    )
  })

  it.each([
    ['name', 'string'],
    ['runs', 'image-list'],
  ])('refuses a stage type with no field %s', (label, type) => {
    const { state } = world()
    const broken = {
      ...state(),
      workbench: {
        ...state().workbench,
        definitions: workbenchDefinitions.map((definition) =>
          definition.id === FLIP_TYPE ?
            { ...definition, fields: definition.fields.filter((candidate) => candidate.label !== label) }
          : definition,
        ),
      },
    }

    expect(actions.addStage(broken, { asset: SHIP, type: FLIP_TYPE }, ids())).toEqual(
      refusal(`The stage type Flip has no field "${label}" of the type ${type}.`),
    )
  })

  it('refuses a type whose script has no key stage, and changes no store', () => {
    const { state, parts } = world()
    const before = { ...parts }
    const scripts = {
      'Flip.script.json': JSON.stringify({ componentType: FLIP_TYPE, props: typeOf(FLIP_TYPE).props }),
      'Flip.ts': 'export default {}\n',
    }
    const unoffered = stageTypesOf(scripts, workbenchDefinitions, false)

    const plan = actions.addStage(
      { ...state(), stageTypes: [...stageTypes.filter((type) => type.componentType !== FLIP_TYPE), ...unoffered] },
      { asset: SHIP, type: FLIP_TYPE },
      ids(),
    )

    expect(unoffered).toHaveLength(1)
    expect(plan).toEqual(refusal(`"${FLIP_TYPE}" is not a stage type.`))
    expect(parts).toEqual(before)
  })
})

describe('the actions of the stages: removeStage and moveStage', () => {
  const three = () => world({ stages: [file(), flip(), generate(), result({ stages: [FILE, FLIP, GENERATE] })] })

  it.each([FLIP, 'Flip'])('removes the stage %s', (stage) => {
    const { state, apply } = three()

    apply(actions.removeStage(state(), { asset: SHIP, stage }, ids()))

    expect(names(state())).toEqual(['File', 'Generate'])
  })

  it('writes the list with no item of the stage, and then removes the component', () => {
    const { state, apply } = three()
    const plan = actions.removeStage(state(), { asset: SHIP, stage: 'Flip' }, ids())

    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/write-fields', 'store/remove-component'])
    expect(listOf(state())).toEqual([FILE, GENERATE])
    expect(componentIds(state())).toEqual([FILE, GENERATE, RESULT])
  })

  it('removes the only stage', () => {
    const { state, apply } = world()

    apply(actions.removeStage(state(), { asset: SHIP, stage: 'File' }, ids()))

    expect(names(state())).toEqual([])
    expect(listOf(state())).toEqual([])
    expect(view(state()).result.component).toBe(RESULT)
  })

  it('takes a component ID before a name', () => {
    const { state, apply } = world({ stages: [file({ name: FLIP }), flip(), result({ stages: [FILE, FLIP] })] })

    apply(actions.removeStage(state(), { asset: SHIP, stage: FLIP }, ids()))

    expect(names(state())).toEqual([FLIP])
  })

  it.each([
    [0, ['Generate', 'File', 'Flip']],
    [1, ['File', 'Generate', 'Flip']],
    [2, ['File', 'Flip', 'Generate']],
  ])('moves a stage to position %i and keeps its values and its flag', (position, expected) => {
    const held = { ...generate({ prompt: 'a ship' }), enabled: false }
    const { state, apply } = world({
      stages: [file(), flip(), held, result({ stages: [FILE, FLIP, GENERATE] })],
    })
    const plan = actions.moveStage(state(), { asset: SHIP, stage: 'Generate', position }, ids())

    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/write-fields'])
    expect(componentIds(state())).toEqual([FILE, FLIP, GENERATE, RESULT])
    expect(names(state())).toEqual(expected)
    expect(state().workbench.entities[0].components.find((component) => component.id === GENERATE)).toEqual(held)
  })

  it('moves a stage down', () => {
    const { state, apply } = three()

    apply(actions.moveStage(state(), { asset: SHIP, stage: 'File', position: 2 }, ids()))

    expect(names(state())).toEqual(['Flip', 'Generate', 'File'])
  })

  it('keeps an item that is no stage in the list', () => {
    const gone = `c_${uuid(99)}`
    const { state, apply } = world({ stages: [file(), flip(), result({ stages: [FILE, gone, FLIP] })] })

    apply(actions.moveStage(state(), { asset: SHIP, stage: 'Flip', position: 0 }, ids()))

    expect(listOf(state())).toEqual([FLIP, FILE, gone])
  })

  it('refuses the position 9 of a pipeline of two stages', () => {
    const { state } = world({ stages: [file(), flip(), result({ stages: [FILE, FLIP] })] })

    expect(actions.moveStage(state(), { asset: SHIP, stage: 'Flip', position: 9 }, ids())).toEqual(
      refusal('The position is not from 0 to 1.'),
    )
  })

  it.each([3, 9, -1, 1.5])('refuses a move to position %s', (position) => {
    const { state } = three()

    expect(actions.moveStage(state(), { asset: SHIP, stage: 'Flip', position }, ids())).toEqual(
      refusal('The position is not from 0 to 2.'),
    )
  })

  it('refuses a stage that the pipeline does not have', () => {
    const { state } = world()

    expect(actions.removeStage(state(), { asset: SHIP, stage: 'Flip' }, ids())).toEqual(
      refusal('The pipeline has no stage "Flip".'),
    )
  })

  it('does not take the pipeline component as a stage', () => {
    const { state } = world()

    expect(actions.removeStage(state(), { asset: SHIP, stage: 'Result' }, ids())).toEqual(
      refusal('The pipeline has no stage "Result".'),
    )
  })
})

describe('the actions of the stages: setStage', () => {
  const pipeline = () => world({ stages: [file(), flip({ axis: 'x' }), result({ stages: [FILE, FLIP] })] })

  it('sets the name and the settings in one input, and the flag in one more', () => {
    const { state, apply } = pipeline()
    const plan = actions.setStage(
      state(),
      { asset: SHIP, stage: 'Flip', enabled: false, name: 'Turn', settings: { axis: 'y' } },
      ids(),
    )
    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/set-component-enabled', 'store/write-fields'])
    expect(view(state()).stages[1]).toMatchObject({
      name: 'Turn',
      enabled: false,
      settings: [{ name: 'axis', value: 'y' }],
    })
  })

  it('turns off the only stage', () => {
    const { state, apply } = world()

    apply(actions.setStage(state(), { asset: SHIP, stage: 'File', enabled: false }, ids()))

    expect(view(state()).stages[0].enabled).toBe(false)
  })

  it('writes the values before it turns a stage on', () => {
    const { state } = world({ stages: [file(), { ...flip(), enabled: false }, result({ stages: [FILE, FLIP] })] })

    const plan = actions.setStage(
      state(),
      { asset: SHIP, stage: 'Flip', enabled: true, settings: { axis: 'y' } },
      ids(),
    )

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/write-fields', 'store/set-component-enabled'])
  })

  it('gives no flag input for the flag that the stage has', () => {
    const { state } = pipeline()

    const plan = actions.setStage(state(), { asset: SHIP, stage: 'Flip', enabled: true }, ids())

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/write-fields'])
  })

  it('clears a setting with null', () => {
    const { state, apply } = pipeline()

    apply(actions.setStage(state(), { asset: SHIP, stage: 'Flip', settings: { axis: null } }, ids()))

    expect(values(state(), FLIP).axis).toBeUndefined()
  })

  it('copies the picture of a bytes setting', () => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage: 'File', settings: { file: H2 } }, ids())).toMatchObject({
      copy: [H2],
    })
  })

  it('copies each picture of an image-list setting', () => {
    const { state } = world({ stages: [file(), generate(), result({ stages: [FILE, GENERATE] })] })
    const references = [item(H1), item(H2, 1, 2)]

    expect(
      actions.setStage(state(), { asset: SHIP, stage: 'Generate', settings: { references } }, ids()),
    ).toMatchObject({ copy: [H1, H2] })
  })

  it.each([
    ['null', null],
    ['an item with no picture', ['text']],
    ['an item that is null', [null]],
  ])('copies nothing for an image-list setting with the value %s', (_, references) => {
    const { state } = world({ stages: [file(), generate(), result({ stages: [FILE, GENERATE] })] })
    const settings = { references: references as FieldValue | null }

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Generate', settings }, ids())).toMatchObject({
      ok: true,
      copy: [],
    })
  })

  it.each(['', '   '])('refuses the name "%s", and the stage keeps its name', (name) => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Flip', name }, ids())).toEqual(
      refusal('The name of a stage is empty.'),
    )
    expect(names(state())).toEqual(['File', 'Flip'])
  })

  it('refuses an empty name before the name of a different stage', () => {
    const { state } = world({ stages: [file({ name: '' }), flip(), result({ stages: [FILE, FLIP] })] })

    expect(actions.setStage(state(), { asset: SHIP, stage: FLIP, name: '' }, ids())).toEqual(
      refusal('The name of a stage is empty.'),
    )
  })

  it('takes a name with spaces at its ends with no change', () => {
    const { state, apply } = pipeline()

    apply(actions.setStage(state(), { asset: SHIP, stage: 'Flip', name: ' Flip ' }, ids()))

    expect(names(state())).toEqual(['File', ' Flip '])
  })

  it('keeps the name of the stage for its own name', () => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Flip', name: 'Flip' }, ids())).toMatchObject({ ok: true })
  })

  it('refuses a name that a different stage has', () => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Flip', name: 'File' }, ids())).toEqual(
      refusal('The pipeline has a stage with the name "File".'),
    )
  })

  it('refuses the name Result', () => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Flip', name: 'Result' }, ids())).toEqual(
      refusal('The name Result is the name of the result of the pipeline.'),
    )
  })

  it.each([
    ['File', 'colour', 'File'],
    ['File', 'output', 'File'],
    ['File', 'name', 'File'],
  ])('refuses the setting %s %s', (stage, setting, label) => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage, settings: { [setting]: 'red' } }, ids())).toEqual(
      refusal(`The stage type ${label} has no setting "${setting}".`),
    )
  })
})

describe('the actions that run a stage and select its output', () => {
  const send = (component: Id, sent?: Record<string, unknown>) => ({
    type: 'update/send',
    payload: { component, name: 'run', ...(sent === undefined ? {} : { values: sent }) },
  })

  it('sends the event run with no values', () => {
    const { state } = world()

    expect(inputsOf(actions.runStage(state(), { asset: SHIP, stage: 'File' }, ids()))).toEqual([send(FILE)])
  })

  it('sends the values of the caller', () => {
    const { state } = world()

    expect(inputsOf(actions.runStage(state(), { asset: SHIP, stage: 'File', values: { add: true } }, ids()))).toEqual([
      send(FILE, { add: true }),
    ])
  })

  it('runs the pipeline component with no stage, also after a failed run', () => {
    const { state } = world({ tasks: { [RESULT]: { status: 'failed' } } })

    expect(inputsOf(actions.runStage(state(), { asset: SHIP }, ids()))).toEqual([send(RESULT)])
  })

  it('refuses a run of a stage whose task works', () => {
    const { state } = world({ tasks: { [FILE]: { status: 'working' } } })

    expect(actions.runStage(state(), { asset: SHIP, stage: FILE }, ids())).toEqual(refusal('The stage File works.'))
  })

  it('refuses a run of the pipeline component whose task works', () => {
    const { state } = world({ tasks: { [RESULT]: { status: 'working' } } })

    expect(actions.runStage(state(), { asset: SHIP }, ids())).toEqual(refusal('The stage Result works.'))
  })

  it.each([
    ['File', FILE],
    [undefined, RESULT],
  ])('sends tasks/stop for the stage %s', (stage, component) => {
    const { state } = world({ tasks: { [component]: { status: 'working' } } })

    expect(inputsOf(actions.stopStage(state(), { asset: SHIP, stage }))).toEqual([
      { type: 'tasks/stop', payload: { component } },
    ])
  })

  const four = [1, 2, 3, 4].map((number) => item(hash(String(number)), 1, number))
  const generated = () =>
    world({
      stages: [
        generate({ runs: four, output: four, made: 'fnv1a64-old' }),
        result({ stages: [GENERATE], input: four }),
      ],
    })

  it('writes the named pictures into output in the order of runs', () => {
    const { state, apply } = generated()

    apply(
      actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.4', hash('2')] }, ids()),
    )

    expect(values(state(), GENERATE)).toMatchObject({
      output: [picked(four[1]), picked(four[3])],
      made: 'fnv1a64-old',
    })
  })

  it('writes runs and output in one input', () => {
    const { state } = generated()

    const inputs = inputsOf(
      actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.2'] }, ids()),
    )

    expect(inputs.map(({ type }) => type)).toEqual(['store/write-fields'])
  })

  it('gives the note picked to each picture that it selects, and removes none', () => {
    const { state, apply } = generated()

    apply(actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.2'] }, ids()))
    apply(actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.3'] }, ids()))

    expect(values(state(), GENERATE).runs).toEqual([four[0], picked(four[1]), picked(four[2]), four[3]])
    expect(values(state(), GENERATE).output).toEqual([picked(four[2])])
  })

  it('writes an empty output', () => {
    const { state, apply } = generated()

    apply(actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: [] }, ids()))

    expect(values(state(), GENERATE).output).toEqual([])
  })

  it('refuses a picture that runs does not hold', () => {
    const { state } = generated()

    expect(
      actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.5'] }, ids()),
    ).toEqual(refusal('The stage Generate has no picture "Generate 1.5".'))
  })
})

describe('keepOutput writes the source hash with no run', () => {
  const two = [item(H1), item(H2, 1, 2)]
  const paid = () => made(generate({ prompt: 'a ship', output: two, runs: two }))
  const pipelineOfPaid = (stage = paid()) =>
    world({ stages: [stage, made(result({ stages: [GENERATE], input: two }))] })
  const keep = (state: PipelineState) => actions.keepOutput(state, { asset: SHIP, stage: 'Generate' })
  const recoded = (state: PipelineState): PipelineState => ({
    ...state,
    stageTypes: state.stageTypes.map((type) =>
      type.componentType === GENERATE_TYPE ? { ...type, code: 'fnv1a64-new' } : type,
    ),
  })

  it('writes made after a change of the code of a type that costs money, and no other field', () => {
    const { state, apply } = pipelineOfPaid()
    const before = values(state(), GENERATE)
    expect(view(recoded(state())).stages[0]).toMatchObject({ cost: true, outOfDate: true })

    const plan = keep(recoded(state()))
    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/write-fields'])
    expect(view(recoded(state())).stages[0].outOfDate).toBe(false)
    expect({ ...values(state(), GENERATE), made: before.made }).toEqual(before)
  })

  it('writes made after a changed setting, and the stage after it keeps its input', () => {
    const { state, apply } = pipelineOfPaid(withValues(paid(), { prompt: 'a rock' }))
    expect(view(state()).stages[0].outOfDate).toBe(true)

    apply(keep(state()))

    expect(view(state()).stages[0].outOfDate).toBe(false)
    expect(values(state(), RESULT).input).toEqual(two)
  })

  it('refuses a stage that is not out of date', () => {
    const { state } = pipelineOfPaid()

    expect(keep(state())).toEqual(refusal('The stage Generate is not out of date.'))
  })

  it('refuses a stage with no output', () => {
    const { state } = world({ stages: [generate(), result({ stages: [GENERATE] })] })

    expect(keep(state())).toEqual(refusal('The stage Generate has no output.'))
  })

  it('refuses a stage whose task works', () => {
    const { state } = world({
      stages: [withValues(paid(), { prompt: 'a rock' }), result({ stages: [GENERATE] })],
      tasks: { [GENERATE]: { status: 'working' } },
    })

    expect(keep(state())).toEqual(refusal('The stage Generate works.'))
  })
})

describe('the marks of adopt', () => {
  it('are the marks of the components', () => {
    const { state, apply } = world({ product: [asset(ROCK, ROCK_IMAGE, { bytes: H1 })], stages: [] })

    apply(actions.adopt(state(), ROCK, ids()))

    expect(state().workbench.entities[0].components).toHaveLength(2)
    for (const component of state().workbench.entities[0].components) {
      expect(values(state(), component.id).made).toBe(componentMark(component, typeOf(component.type)))
    }
  })
})

describe('a stage type that is not complete', () => {
  const without = (state: PipelineState, label: string): PipelineState => ({
    ...state,
    workbench: {
      ...state.workbench,
      definitions: state.workbench.definitions.map((definition) =>
        definition.id !== FLIP_TYPE ?
          definition
        : { ...definition, fields: definition.fields.filter((candidate) => candidate.label !== label) },
      ),
    },
  })
  const pipeline = () => world({ stages: [file(), flip(), result({ stages: [FILE, FLIP] })] }).state()

  it.each(['name', 'output', 'runs', 'made'])('has no stage of a type with no field %s', (label) => {
    expect(actions.keepOutput(without(pipeline(), label), { asset: SHIP, stage: FLIP })).toEqual(
      refusal(`The pipeline has no stage "${FLIP}".`),
    )
  })

  it('refuses to adopt a picture when the stage type File is not loaded', () => {
    const { state } = world({ product: [asset(ROCK, ROCK_IMAGE, { bytes: H1 })], stages: [] })
    const unloaded = { ...state(), stageTypes: stageTypes.filter((type) => type.componentType !== FILE_TYPE) }

    expect(actions.adopt(unloaded, ROCK, ids())).toEqual(refusal(`"${FILE_TYPE}" is not a stage type.`))
  })
})

describe('removePictures removes pictures of a stage', () => {
  const four = [1, 2, 3, 4].map((number) => item(hash(String(number)), 1, number))
  const kept = new Set<string>()
  const held = (extra: Partial<Parameters<typeof world>[0]> = {}, items = four, output = [four[1]]) =>
    world({
      stages: [generate({ runs: items, output, made: 'fnv1a64-old' }), result({ stages: [GENERATE], input: output })],
      ...extra,
    })

  it('removes the pictures from runs in one write-fields input', () => {
    const { state, apply } = held()
    const plan = actions.removePictures(
      state(),
      { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.1', hash('3')] },
      kept,
    )

    expect(inputsOf(plan).map(({ type }) => type)).toEqual(['store/write-fields'])
    apply(plan)
    expect(values(state(), GENERATE).runs).toEqual([four[1], four[3]])
  })

  it('refuses a picture of the output of its stage', () => {
    const { state } = held()

    expect(
      actions.removePictures(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.2'] }, kept),
    ).toEqual(refusal('The picture Generate 1.2 is in the output.'))
  })

  it('refuses a picture that a reference of a stage holds', () => {
    const { state } = held({
      stages: [
        generate({ runs: four, output: [four[1]], references: [{ image: hash('1'), notes: { name: 'Style' } }] }),
        result({ stages: [GENERATE] }),
      ],
    })

    expect(
      actions.removePictures(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.1'] }, kept),
    ).toEqual(refusal(`The picture Generate 1.1 is a reference of ${SHIP}.`))
  })

  it('refuses a picture that does not exist', () => {
    const { state } = held()

    expect(
      actions.removePictures(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.9'] }, kept),
    ).toEqual(refusal('The stage Generate has no picture "Generate 1.9".'))
  })

  it('changes nothing in a store before the plan is applied', () => {
    const { state } = held()
    const before = state()

    actions.removePictures(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.1'] }, kept)

    expect(state().workbench).toBe(before.workbench)
  })
})

describe('a removal of a kept picture needs force', () => {
  const picked = (held: { image: string; notes: Record<string, string | number | boolean> }) => ({
    ...held,
    notes: { ...held.notes, picked: true },
  })
  const runs = [item(hash('1'), 1, 1), picked(item(hash('2'), 1, 2)), item(hash('3'), 1, 3)]
  const stages = () => [generate({ runs, output: [runs[2]] }), result({ stages: [GENERATE], input: [runs[2]] })]

  it('refuses a picked picture with no force', () => {
    const { state } = world({ stages: stages() })

    expect(
      actions.removePictures(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.2'] }, new Set()),
    ).toEqual(refusal('The picture Generate 1.2 is picked. Give force to remove it.'))
  })

  it('refuses a picture of a state of the history with no force', () => {
    const { state } = world({ stages: stages() })

    expect(
      actions.removePictures(
        state(),
        { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.1'] },
        new Set([hash('1')]),
      ),
    ).toEqual(refusal('The picture Generate 1.1 is in an earlier state. Give force to remove it.'))
  })

  it('removes both with force', () => {
    const { state, apply } = world({ stages: stages() })

    apply(
      actions.removePictures(
        state(),
        { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.1', 'Generate 1.2'], force: true },
        new Set([hash('1')]),
      ),
    )

    expect(values(state(), GENERATE).runs).toEqual([runs[2]])
  })

  it('still refuses a picture of the output with force', () => {
    const { state } = world({ stages: stages() })

    expect(
      actions.removePictures(
        state(),
        { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.3'], force: true },
        new Set(),
      ),
    ).toEqual(refusal('The picture Generate 1.3 is in the output.'))
  })
})

describe('collectGarbage removes the plan after a confirmation', () => {
  const none = () => new Set<string>()
  const six = [1, 2, 3, 4, 5, 6].map((number) => item(hash(String(number)), 1, number))
  const stages = () => [
    generate({ runs: six, output: [six[0]], made: 'fnv1a64-old' }),
    made(result({ stages: [GENERATE], input: [six[0]] })),
  ]

  it('gives one write-fields input for a pipeline, and removes the garbage', () => {
    const { state, apply } = world({ stages: stages() })
    const plan = garbagePlan(state(), none)

    const collected = actions.collectGarbage(state(), plan)

    expect(inputsOf(collected).map(({ type }) => type)).toEqual(['store/write-fields'])
    apply(collected)
    expect(values(state(), GENERATE).runs).toEqual([six[0]])
    expect(plan.pictures).toHaveLength(5)
  })

  it('gives no input for an empty plan', () => {
    const { state } = world()

    expect(inputsOf(actions.collectGarbage(state(), garbagePlan(state(), none)))).toEqual([])
  })

  it('removes a pipeline entity whose asset is gone', () => {
    const { state, apply } = world({ product: [sound] })
    const plan = garbagePlan(state(), none)

    expect(plan.entities).toEqual([PIPELINE])
    apply(actions.collectGarbage(state(), plan))

    expect(componentIds(state())).toEqual([])
  })

  it('refuses while a stage of a pipeline of the plan works', () => {
    const { state } = world({ stages: stages(), tasks: { [GENERATE]: { status: 'working' } } })

    expect(actions.collectGarbage(state(), garbagePlan(state(), none))).toEqual(
      refusal('A stage works. Try again after the run.'),
    )
  })

  it('refuses a picture that the pipeline does not have', () => {
    const { state } = world({ stages: stages() })

    expect(
      actions.collectGarbage(state(), {
        pictures: [{ asset: SHIP, stage: GENERATE, label: 'Generate 9.9', image: hash('9') }],
        entities: [],
      }),
    ).toEqual(refusal('The stage Generate has no picture "Generate 9.9".'))
  })
})

describe('promotePicture makes a picture its own asset', () => {
  const assetName = ({ product }: PipelineState, id: Id) =>
    nameOf(product.assets.find((candidate) => candidate.id === id) as Model['assets'][number], product.definitions)
  const runs = [item(hash('1'), 1, 1), item(hash('3'), 1, 3)]
  const stages = () => [generate({ runs, output: [runs[0]] }), result({ stages: [GENERATE], input: [runs[0]] })]

  it('copies the bytes into the product and adds an asset and a pipeline with one file stage', () => {
    const { state, apply } = world({ stages: stages() })

    const plan = actions.promotePicture(state(), { asset: SHIP, stage: 'Generate', picture: 'Generate 1.3' }, ids())

    expect(plan).toMatchObject({ ok: true, copy: [], copyToProduct: [hash('3')], made: {} })
    apply(plan)
    const asset = (plan as Extract<Plan, { ok: true }>).made.asset
    expect(assetName(state(), asset)).toBe('Generate 1.3')
    expect(view(state(), asset).stages).toMatchObject([{ typeLabel: 'File' }])
    expect(view(state(), asset).stages[0].settings).toMatchObject([{ name: 'file', value: hash('3') }])
  })

  it('keeps the picture in its stage', () => {
    const { state, apply } = world({ stages: stages() })

    apply(actions.promotePicture(state(), { asset: SHIP, stage: 'Generate', picture: hash('3') }, ids()))

    expect(values(state(), GENERATE).runs).toEqual(runs)
  })

  it('takes the name of the argument', () => {
    const { state, apply } = world({ stages: stages() })
    const plan = actions.promotePicture(
      state(),
      { asset: SHIP, stage: 'Generate', picture: 'Generate 1.3', name: 'Boss' },
      ids(),
    )

    apply(plan)

    expect(assetName(state(), (plan as Extract<Plan, { ok: true }>).made.asset)).toBe('Boss')
  })

  it('refuses a picture that the stage does not have', () => {
    const { state } = world({ stages: stages() })

    expect(actions.promotePicture(state(), { asset: SHIP, stage: 'Generate', picture: 'Generate 2.2' }, ids())).toEqual(
      refusal('The stage Generate has no picture "Generate 2.2".'),
    )
  })
})
