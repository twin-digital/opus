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
  componentMark,
  FILE_TYPE,
  readPipeline,
  readPipelines,
  RESULT_TYPE,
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

const stageType = (componentType: Id, stage: StageSidecar): StageType => {
  const definition = workbenchDefinitions.find(({ id }) => id === componentType) as ComponentTypeDefinition
  return { componentType, label: definition.label, builtIn: false, stage, props: newPropMap(definition).props }
}

const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, { run: 'automatic' }),
  stageType(RESULT_TYPE, { run: 'automatic', state: ['pushed', 'sized'] }),
  stageType(FLIP_TYPE, { run: 'automatic', each: true }),
  stageType(GENERATE_TYPE, { run: 'manual', cost: true }),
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
  stageComponent(RESULT_TYPE, RESULT, { name: 'Result', target: SHIP_IMAGE, ...values })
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
  const state = (): PipelineState => ({ product: parts.product, workbench: parts.store, tasks, stageTypes })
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

describe('an action gives a plan and sends nothing', () => {
  it('changes no store before the plan is applied', () => {
    const { state, parts } = world()
    const before = { ...parts }

    actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, ids())
    actions.setAssetSize(state(), { asset: SHIP, width: 8, height: 8 })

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
    expect(actions.stopStage(state(), { asset: id, stage: 'Result' })).toEqual(refusal('The asset has no picture.'))
  })
})

describe('newImageAsset makes an asset and its pipeline', () => {
  const only = (state: PipelineState) =>
    readPipelines(state).filter((pipeline) => pipeline.asset !== SHIP) as ReturnType<typeof readPipelines>

  it('makes an empty image asset with only the result stage', () => {
    const { state, apply } = world()
    const plan = actions.newImageAsset(state(), { source: 'empty' }, ids())
    apply(plan)

    const [pipeline] = only(state())
    expect(plan).toMatchObject({ copy: [], made: { asset: pipeline.asset, entity: pipeline.entity } })
    expect(pipeline.stages.map((stage) => [stage.typeLabel, stage.name])).toEqual([['Result', 'Result']])
    expect(state().product.assets.at(-1)?.components).toEqual([
      { id: pipeline.target, type: IMAGE_TYPE, enabled: true, fields: {} },
    ])
  })

  it('makes an asset from a file with a File stage and the result stage, and copies the file', () => {
    const { state, apply } = world()
    const plan = actions.newImageAsset(state(), { source: 'file', file: H2 }, ids())
    apply(plan)

    const [pipeline] = only(state())
    expect(plan).toMatchObject({ copy: [H2] })
    expect(pipeline.stages.map((stage) => stage.name)).toEqual(['File', 'Result'])
    expect(pipeline.stages[0].settings).toMatchObject([{ name: 'file', value: H2 }])
    expect(pipeline.active).toBeUndefined()
  })

  it('adds the pipeline before the asset, so that no asset is there with no pipeline', () => {
    const { state } = world()

    const plan = actions.newImageAsset(state(), { source: 'empty' }, ids())

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/add-entity', 'product/add-asset'])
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

  it('gives a File stage and a result stage that hold the picture, with no stage out of date', () => {
    const { state, apply } = rock({ bytes: H1, width: 8, height: 4 })
    const plan = actions.adopt(state(), ROCK, ids())
    apply(plan)

    const pipeline = view(state(), ROCK)
    expect(plan).toMatchObject({ copy: [H1], made: { entity: pipeline.entity } })
    expect(inputsOf(plan).map((input) => input.type)).toEqual(['store/add-entity'])
    expect(pipeline).toMatchObject({ settled: true, active: H1, size: { width: 8, height: 4 } })
    expect(pipeline.stages.map((stage) => [stage.name, stage.outOfDate])).toEqual([
      ['File', false],
      ['Result', false],
    ])
    const [source, last] = pipeline.stages.map((stage) => values(state(), stage.component))
    expect(source).toMatchObject({ file: H1, output: [item(H1)], runs: [item(H1)], run: 1, taken: [] })
    expect(last).toMatchObject({
      target: ROCK_IMAGE,
      input: [item(H1)],
      output: [item(H1)],
      run: 1,
      pushed: H1,
      sized: '8x4',
    })
    expect(pipeline.stages.map((stage) => stage.output[0].label)).toEqual(['File 1.1', 'Result 1.1'])
  })

  it('writes the empty text as the size of an asset with no size', () => {
    const { state, apply } = rock({ bytes: H1 })
    apply(actions.adopt(state(), ROCK, ids()))

    expect(values(state(), view(state(), ROCK).stages[1].component).sized).toBe('')
    expect(view(state(), ROCK).settled).toBe(true)
  })

  it('gives only the result stage for an asset with no picture', () => {
    const { state, apply } = rock({})
    const plan = actions.adopt(state(), ROCK, ids())
    apply(plan)

    expect(plan).toMatchObject({ copy: [] })
    expect(view(state(), ROCK).stages.map((stage) => [stage.name, stage.outOfDate])).toEqual([['Result', true]])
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

describe('setAssetSize writes the size of the asset', () => {
  const size = (state: PipelineState) => view(state).size

  it('writes width and height in one product input', () => {
    const { state, apply } = world()
    const plan = actions.setAssetSize(state(), { asset: SHIP, width: 8, height: 16 })
    apply(plan)

    expect(inputsOf(plan).map((input) => input.type)).toEqual(['product/write-fields'])
    expect(size(state())).toEqual({ width: 8, height: 16 })
  })

  it('clears the two fields with no values', () => {
    const { state, apply } = world({ product: [asset(SHIP, SHIP_IMAGE, { width: 8, height: 8 })] })

    apply(actions.setAssetSize(state(), { asset: SHIP }))

    expect(size(state())).toEqual({})
  })

  it.each([
    [1, 1],
    [1024, 1024],
  ])('takes %i by %i', (width, height) => {
    const { state } = world()

    expect(actions.setAssetSize(state(), { asset: SHIP, width, height })).toMatchObject({ ok: true })
  })

  it.each([
    [8, undefined],
    [undefined, 8],
    [0, 8],
    [8, 1025],
    [8, 1.5],
    [-1, 8],
  ])('refuses %s by %s', (width, height) => {
    const { state } = world()

    expect(actions.setAssetSize(state(), { asset: SHIP, width, height })).toEqual(
      refusal('The size of the asset is not from 1 to 1024 pixels.'),
    )
  })

  it('writes the size of an image asset with no pipeline', () => {
    const { state, apply } = world({ product: [asset(ROCK, ROCK_IMAGE)], stages: [] })

    apply(actions.setAssetSize(state(), { asset: ROCK, width: 8, height: 8 }))

    expect(state().product.assets[0].components[0].fields).toEqual(imageValues({ width: 8, height: 8 }))
  })

  it('refuses an asset that is not an image asset', () => {
    const { state } = world()

    expect(actions.setAssetSize(state(), { asset: BOOM, width: 8, height: 8 })).toEqual(
      refusal('The asset has no picture.'),
    )
  })
})

describe('the actions of the stages: addStage', () => {
  it('adds a step before the result stage, out of date', () => {
    const { state, apply } = world()
    const plan = actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, ids())
    apply(plan)

    expect(names(state())).toEqual(['File', 'Flip', 'Result'])
    expect(view(state()).stages[1]).toMatchObject({ outOfDate: true })
    expect(plan).toMatchObject({ made: { component: view(state()).stages[1].component }, copy: [] })
  })

  it.each([
    [0, ['Flip', 'File', 'Result']],
    [1, ['File', 'Flip', 'Result']],
  ])('adds at position %i', (position, expected) => {
    const { state, apply } = world()

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position }, ids()))

    expect(names(state())).toEqual(expected)
  })

  it('counts the position in stages, not in components', () => {
    const { state, apply } = world({ stages: [note, file(), result()] })

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position: 0 }, ids()))

    expect(state().workbench.entities[0].components.map((component) => component.type)).toEqual([
      OTHER_TYPE,
      FLIP_TYPE,
      FILE_TYPE,
      RESULT_TYPE,
    ])
  })

  it('gives a second stage of a type a different name', () => {
    const { state, apply } = world()
    const newId = ids()

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, newId))
    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, newId))
    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, newId))

    expect(names(state())).toEqual(['File', 'Flip', 'Flip 2', 'Flip 3', 'Result'])
  })

  it('skips a name that a renamed stage has', () => {
    const { state, apply } = world({ stages: [file({ name: 'Flip' }), result()] })

    apply(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE }, ids()))

    expect(names(state())).toEqual(['Flip', 'Flip 2', 'Result'])
  })

  it.each([2, 9, -1, 0.5])('refuses the position %s', (position) => {
    const { state } = world()

    expect(actions.addStage(state(), { asset: SHIP, type: FLIP_TYPE, position }, ids())).toEqual(
      refusal('The result stage is always the last stage.'),
    )
  })

  it('refuses a type that is not a stage type', () => {
    const { state } = world()

    expect(actions.addStage(state(), { asset: SHIP, type: OTHER_TYPE }, ids())).toEqual(
      refusal(`"${OTHER_TYPE}" is not a stage type.`),
    )
  })

  it('refuses a second result stage', () => {
    const { state } = world()

    expect(actions.addStage(state(), { asset: SHIP, type: RESULT_TYPE }, ids())).toEqual(
      refusal('The pipeline has one result stage.'),
    )
  })

  it('refuses a stage type with no field name', () => {
    const { state } = world()
    const broken = {
      ...state(),
      workbench: {
        ...state().workbench,
        definitions: workbenchDefinitions.map((definition) =>
          definition.id === FLIP_TYPE ? { ...definition, fields: definition.fields.slice(1) } : definition,
        ),
      },
    }

    expect(actions.addStage(broken, { asset: SHIP, type: FLIP_TYPE }, ids())).toEqual(
      refusal('The stage type Flip has no field "name" of the type string.'),
    )
  })
})

describe('the actions of the stages: removeStage and moveStage', () => {
  const three = () => world({ stages: [file(), flip(), generate(), result()] })

  it.each([FLIP, 'Flip'])('removes the stage %s', (stage) => {
    const { state, apply } = three()

    apply(actions.removeStage(state(), { asset: SHIP, stage }, ids()))

    expect(names(state())).toEqual(['File', 'Generate', 'Result'])
  })

  it('takes a component ID before a name', () => {
    const { state, apply } = world({ stages: [file({ name: FLIP }), flip(), result()] })

    apply(actions.removeStage(state(), { asset: SHIP, stage: FLIP }, ids()))

    expect(names(state())).toEqual([FLIP, 'Result'])
  })

  it.each([
    [0, ['Generate', 'File', 'Flip', 'Result']],
    [1, ['File', 'Generate', 'Flip', 'Result']],
    [2, ['File', 'Flip', 'Generate', 'Result']],
  ])('moves a stage to position %i and keeps its values and its flag', (position, expected) => {
    const held = { ...generate({ prompt: 'a ship' }), enabled: false }
    const { state, apply } = world({ stages: [file(), flip(), held, result()] })

    apply(actions.moveStage(state(), { asset: SHIP, stage: 'Generate', position }, ids()))

    expect(names(state())).toEqual(expected)
    expect(state().workbench.entities[0].components.find((component) => component.id === GENERATE)).toEqual(held)
  })

  it('moves a stage down', () => {
    const { state, apply } = three()

    apply(actions.moveStage(state(), { asset: SHIP, stage: 'File', position: 2 }, ids()))

    expect(names(state())).toEqual(['Flip', 'Generate', 'File', 'Result'])
  })

  it.each([3, 9, -1, 1.5])('refuses a move to position %s', (position) => {
    const { state } = three()

    expect(actions.moveStage(state(), { asset: SHIP, stage: 'Flip', position }, ids())).toEqual(
      refusal('The result stage is always the last stage.'),
    )
  })

  it('refuses a removal of the result stage', () => {
    const { state } = world()

    expect(actions.removeStage(state(), { asset: SHIP, stage: 'Result' }, ids())).toEqual(
      refusal('The result stage cannot be removed.'),
    )
  })

  it('refuses a move of the result stage', () => {
    const { state } = world()

    expect(actions.moveStage(state(), { asset: SHIP, stage: 'Result', position: 0 }, ids())).toEqual(
      refusal('The result stage is always the last stage.'),
    )
  })

  it('refuses a stage that the pipeline does not have', () => {
    const { state } = world()

    expect(actions.removeStage(state(), { asset: SHIP, stage: 'Flip' }, ids())).toEqual(
      refusal('The pipeline has no stage "Flip".'),
    )
  })
})

describe('the actions of the stages: setStage', () => {
  const pipeline = () => world({ stages: [file(), flip({ axis: 'x' }), result()] })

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

  it('writes the values before it turns a stage on', () => {
    const { state } = world({ stages: [file(), { ...flip(), enabled: false }, result()] })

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
    const { state } = world({ stages: [file(), generate(), result()] })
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
    const { state } = world({ stages: [file(), generate(), result()] })
    const settings = { references: references as FieldValue | null }

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Generate', settings }, ids())).toMatchObject({
      ok: true,
      copy: [],
    })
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

  it.each([
    ['File', 'colour', 'File'],
    ['File', 'output', 'File'],
    ['File', 'name', 'File'],
    ['Result', 'pushed', 'Result'],
  ])('refuses the setting %s %s', (stage, setting, label) => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage, settings: { [setting]: 'red' } }, ids())).toEqual(
      refusal(`The stage type ${label} has no setting "${setting}".`),
    )
  })

  it('gives the result stage the setting pick and not the setting target', () => {
    const { state } = pipeline()

    expect(view(state()).stages[2].settings.map(({ name }) => name)).toEqual(['pick'])
  })

  it.each([
    ['the image of a different asset', ROCK_IMAGE],
    ['null', null],
  ])('refuses the setting target of the result stage with %s', (_, target) => {
    const { state } = world({
      product: [asset(SHIP, SHIP_IMAGE, { bytes: H1 }), asset(ROCK, ROCK_IMAGE, { bytes: H2 })],
      stages: [file(), result()],
    })

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Result', settings: { target } }, ids())).toEqual(
      refusal('The stage type Result has no setting "target".'),
    )
  })

  it('refuses to turn off the result stage', () => {
    const { state } = pipeline()

    expect(actions.setStage(state(), { asset: SHIP, stage: 'Result', enabled: false }, ids())).toEqual(
      refusal('The result stage cannot be turned off.'),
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

  it.each([
    [{ width: 8, height: 4 }, '8x4'],
    [{}, ''],
  ])('gives a run of the result stage the size of %o', (size, text) => {
    const { state } = world({ product: [asset(SHIP, SHIP_IMAGE, size)] })

    expect(
      inputsOf(actions.runStage(state(), { asset: SHIP, stage: 'Result', values: { size: 'x', add: true } }, ids())),
    ).toEqual([send(RESULT, { size: text, add: true })])
  })

  it('refuses a run of a stage whose task works', () => {
    const { state } = world({ tasks: { [FILE]: { status: 'working' } } })

    expect(actions.runStage(state(), { asset: SHIP, stage: FILE }, ids())).toEqual(refusal('The stage File works.'))
  })

  it('sends tasks/stop', () => {
    const { state } = world({ tasks: { [FILE]: { status: 'working' } } })

    expect(inputsOf(actions.stopStage(state(), { asset: SHIP, stage: 'File' }))).toEqual([
      { type: 'tasks/stop', payload: { component: FILE } },
    ])
  })

  const four = [1, 2, 3, 4].map((number) => item(hash(String(number)), 1, number))
  const generated = () =>
    world({ stages: [generate({ runs: four, output: four, made: 'fnv1a64-old' }), result({ input: four })] })

  it('writes the named pictures into output in the order of runs', () => {
    const { state, apply } = generated()

    apply(
      actions.selectOutput(state(), { asset: SHIP, stage: 'Generate', pictures: ['Generate 1.4', hash('2')] }, ids()),
    )

    expect(values(state(), GENERATE)).toMatchObject({ output: [four[1], four[3]], made: 'fnv1a64-old' })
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

describe('the marks of adopt', () => {
  it('are the marks of the components', () => {
    const { state, apply } = world({ product: [asset(ROCK, ROCK_IMAGE, { bytes: H1 })], stages: [] })

    apply(actions.adopt(state(), ROCK, ids()))

    for (const component of state().workbench.entities[0].components) {
      const { stage, props } = typeOf(component.type)
      expect(values(state(), component.id).made).toBe(componentMark(component, stage, props))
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
  const pipeline = () => world({ stages: [file(), flip(), result()] }).state()

  it('refuses a new name with no field name', () => {
    expect(actions.setStage(without(pipeline(), 'name'), { asset: SHIP, stage: FLIP, name: 'Turn' }, ids())).toEqual(
      refusal('The stage type Flip has no field "name" of the type string.'),
    )
  })

  it.each(['output', 'runs'])('refuses a selected output with no field %s', (label) => {
    expect(
      actions.selectOutput(without(pipeline(), label), { asset: SHIP, stage: 'Flip', pictures: [] }, ids()),
    ).toEqual(refusal(`The stage type Flip has no field "${label}" of the type image-list.`))
  })

  it('refuses to adopt a picture when the stage type File is not loaded', () => {
    const { state } = world({ product: [asset(ROCK, ROCK_IMAGE, { bytes: H1 })], stages: [] })
    const unloaded = { ...state(), stageTypes: stageTypes.filter((type) => type.componentType !== FILE_TYPE) }

    expect(actions.adopt(unloaded, ROCK, ids())).toEqual(refusal(`"${FILE_TYPE}" is not a stage type.`))
  })
})
