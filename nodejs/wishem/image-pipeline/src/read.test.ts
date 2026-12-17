import { validateModel, type Component, type FieldValue, type Model } from '@thrashplay/wishem-core'
import { stage, type MadePicture } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import {
  builtInDefinitions,
  FILE_FIELDS,
  FILE_TYPE,
  fileStageOf,
  imageType,
  PIPELINE_TYPE,
  readPipeline,
  readPipelines,
  stageTypesOf,
  type PipelineState,
  type StageType,
} from './index.js'
import {
  FLIP_TYPE,
  GENERATE_TYPE,
  imageAsset,
  item,
  made,
  pipelineEntity,
  SOUND_TYPE,
  stageComponent,
  stageTypeOf,
  stateOf,
  withValues,
  workbenchDefinitions,
} from './test/models.js'

const emptyModel = (definitions: Model['definitions']): Model => ({ definitions, entities: [], assets: [] })

const labelsOf = (type: string) =>
  builtInDefinitions.find((definition) => definition.id === type)?.fields.map((field) => [field.label, field.type])

const STANDARD = [
  ['name', 'string'],
  ['input', 'image-list'],
  ['output', 'image-list'],
  ['runs', 'image-list'],
  ['run', 'number'],
  ['made', 'string'],
  ['taken', 'image-list'],
  ['problem', 'string'],
  ['spent', 'number'],
]

describe('the built-in definitions', () => {
  it('are a valid model', () => {
    expect(validateModel(emptyModel([...builtInDefinitions])).ok).toBe(true)
  })

  it('give File the standard fields and file', () => {
    expect(labelsOf(FILE_TYPE)).toEqual([...STANDARD, ['file', 'bytes']])
  })

  it('give Pipeline the standard fields, stages, target, width, height, blank, pick, pushed, and hold', () => {
    expect(labelsOf(PIPELINE_TYPE)).toEqual([
      ...STANDARD,
      ['stages', 'component-list'],
      ['target', 'component'],
      ['width', 'number'],
      ['height', 'number'],
      ['blank', 'string'],
      ['pick', 'string'],
      ['pushed', 'string'],
      ['hold', 'boolean'],
    ])
  })
})

describe('imageType', () => {
  const image = (id: string, accept: string[], extra: ('width' | 'height')[] = ['width', 'height']) => ({
    id,
    label: id,
    fields: [
      { id: `${id}-bytes`, label: 'bytes', type: 'bytes' as const, accept },
      ...extra.map((label) => ({ id: `${id}-${label}`, label, type: 'number' as const })),
    ],
  })

  it('gives the first type with bytes that accept an image, width, and height', () => {
    const product = emptyModel([
      image('sound', ['audio/*']),
      image('half', ['image/*'], ['width']),
      image('png', ['image/png']),
      image('picture', ['image/*']),
      image('second', ['image/*']),
    ])
    expect(imageType(product)?.id).toBe('picture')
  })

  it('gives no value for a product with no image type', () => {
    expect(imageType(emptyModel([image('sound', ['audio/*'])]))).toBeUndefined()
  })
})

const result = (values: Record<string, FieldValue> = {}) =>
  stageComponent(PIPELINE_TYPE, 'c_result', { name: 'Result', target: 'c_ship', ...values })
/**
 * The pipeline component whose list names the components.
 */
const listing = (stages: readonly string[], values: Record<string, FieldValue> = {}) => result({ stages, ...values })
const file = (values: Record<string, FieldValue> = {}) =>
  stageComponent(FILE_TYPE, 'c_file', { name: 'File', file: 'h1', ...values })
const flip = (values: Record<string, FieldValue> = {}) =>
  stageComponent(FLIP_TYPE, 'c_flip', { name: 'Flip', ...values })
const generate = (values: Record<string, FieldValue> = {}) =>
  stageComponent(GENERATE_TYPE, 'c_generate', { name: 'Generate', ...values })

/**
 * The state of one pipeline of the asset `ship` with the components.
 */
const shipOf = (components: Component[], tasks?: unknown, size: { width?: number; height?: number } = {}) =>
  stateOf([imageAsset('ship', { bytes: 'h1', ...size })], [pipelineEntity('e_1', ...components)], tasks)

const read = (state: PipelineState) => {
  const view = readPipeline(state, 'ship')
  expect(view).toBeDefined()
  return view as NonNullable<typeof view>
}

const stageOf = (state: PipelineState, component: string) =>
  read(state).stages.find((candidate) => candidate.component === component) as NonNullable<
    ReturnType<typeof read>['stages'][number]
  >

describe('a pipeline is an entity of the workbench model', () => {
  it('gives the stages of the pipeline of an asset in the order of the list, not of the components', () => {
    const view = read(shipOf([flip(), listing(['c_file', 'c_flip']), file()]))

    expect(view).toMatchObject({ asset: 'ship', target: 'c_ship', entity: 'e_1', active: 'h1', problems: [] })
    expect(view.stages.map((shown) => shown.typeLabel)).toEqual(['File', 'Flip'])
    expect(view.result.component).toBe('c_result')
  })

  it('gives a changed order with no component moved', () => {
    const state = shipOf([file(), flip(), listing(['c_flip', 'c_file'])])

    expect(read(state).stages.map((shown) => shown.typeLabel)).toEqual(['Flip', 'File'])
    expect(state.workbench.entities[0].components.map((component) => component.id)).toEqual([
      'c_file',
      'c_flip',
      'c_result',
    ])
  })

  it('takes a stage that is on a different entity', () => {
    const state = stateOf(
      [imageAsset('ship')],
      [pipelineEntity('e_1', listing(['c_flip'])), pipelineEntity('e_2', flip())],
    )

    expect(read(state).stages.map((shown) => shown.component)).toEqual(['c_flip'])
  })

  it('does not list a pipeline whose asset is gone', () => {
    const state = stateOf(
      [imageAsset('ship')],
      [pipelineEntity('e_gone', result({ target: 'c_gone' })), pipelineEntity('e_1', result())],
    )

    expect(readPipelines(state).map((view) => view.entity)).toEqual(['e_1'])
  })

  it('lists no asset that has no pipeline', () => {
    const state = stateOf([imageAsset('rock'), imageAsset('ship')], [pipelineEntity('e_1', result())])

    expect(readPipelines(state).map((view) => view.asset)).toEqual(['ship'])
    expect(readPipeline(state, 'rock')).toBeUndefined()
    expect(readPipeline(state, 'none')).toBeUndefined()
  })

  it.each([
    ['no pipeline component', [file()]],
    ['a disabled pipeline component', [file(), { ...result(), enabled: false }]],
    ['two pipeline components', [result(), { ...result(), id: 'c_other' }]],
  ])('is not an entity with %s', (_, components) => {
    expect(readPipeline(shipOf(components), 'ship')).toBeUndefined()
  })

  it('has no stage for a component that the list does not name', () => {
    expect(read(shipOf([flip(), file(), listing(['c_file'])])).stages.map((shown) => shown.component)).toEqual([
      'c_file',
    ])
  })

  it('has no stage with no list', () => {
    expect(read(shipOf([file(), result()])).stages).toEqual([])
  })

  it('is not there when the type Pipeline is not loaded', () => {
    const state = shipOf([file(), listing(['c_file'])])

    expect(
      readPipeline(
        { ...state, stageTypes: state.stageTypes.filter((type) => type.componentType !== PIPELINE_TYPE) },
        'ship',
      ),
    ).toBeUndefined()
  })
})

describe('the list skips an item that is gone or disabled', () => {
  const pictures = [item('h1')]
  const source = () => made(file({ output: pictures }))
  const last = () => made(generate({ input: pictures }))

  it('skips a removed component with no problem, and the stage before feeds the stage after', () => {
    const view = read(shipOf([last(), source(), made(listing(['c_file', 'c_flip', 'c_generate'], { input: [] }))]))

    expect(view.stages.map((shown) => shown.component)).toEqual(['c_file', 'c_generate'])
    expect(view.problems).toEqual([])
    expect(view.settled).toBe(true)
  })

  it('gives a disabled stage with enabled false, and the stage before feeds the stage after', () => {
    const off = { ...flip(), enabled: false }
    const view = read(shipOf([last(), off, source(), made(listing(['c_file', 'c_flip', 'c_generate'], { input: [] }))]))

    expect(view.stages.map((shown) => [shown.component, shown.enabled])).toEqual([
      ['c_file', true],
      ['c_flip', false],
      ['c_generate', true],
    ])
    expect(view.settled).toBe(true)
  })
})

describe('the list accepts only a stage component', () => {
  const refused = (state: PipelineState) => {
    const view = read(state)
    return [view.stages.map((shown) => shown.component), view.problems]
  }

  it('skips a component of the product', () => {
    expect(refused(shipOf([file(), listing(['c_ship', 'c_file'])]))).toEqual([
      ['c_file'],
      ['The stage list names a component of the product.'],
    ])
  })

  it('skips a component of an entity of the product', () => {
    const state = shipOf([listing(['c_loose'])])
    const loose = { id: 'c_loose', type: SOUND_TYPE, enabled: true, fields: {} }

    expect(
      refused({
        ...state,
        product: { ...state.product, entities: [{ id: 'e_p', enabled: true, components: [loose] }] },
      }),
    ).toEqual([[], ['The stage list names a component of the product.']])
  })

  it.each([
    ['the pipeline itself', [], 'c_result'],
    ['a different pipeline component', [{ ...result(), id: 'c_other', enabled: false }], 'c_other'],
  ])('skips %s', (_, extra, id) => {
    expect(refused(shipOf([...extra, listing([id])]))).toEqual([[], ['The stage list names a pipeline.']])
  })

  const two = (files: PipelineState['files'], order = ['e_hero', 'e_ship']) => {
    const shared = flip()
    const entities = {
      e_hero: pipelineEntity('e_hero', shared, { ...listing(['c_flip'], { target: 'c_hero' }), id: 'c_hero_result' }),
      e_ship: pipelineEntity('e_ship', listing(['c_flip'])),
    }
    return stateOf(
      [imageAsset('hero'), imageAsset('ship')],
      order.map((id) => entities[id as keyof typeof entities]),
      {},
      files,
    )
  }
  const stagesOf = (state: PipelineState, asset: string) =>
    readPipeline(state, asset)?.stages.map((shown) => shown.component)

  it('gives a stage of two pipelines to the earlier one, with the path of its asset in the problem', () => {
    const state = two({ hero: ['assets/hero.png'], ship: ['assets/ship.png'] })

    expect(stagesOf(state, 'hero')).toEqual(['c_flip'])
    expect(refused(state)).toEqual([[], ['The stage Flip is a stage of the pipeline of assets/hero.png too.']])
  })

  it('takes the order of the entities, not of the assets', () => {
    const state = two({ hero: ['assets/hero.png'], ship: ['assets/ship.png'] }, ['e_ship', 'e_hero'])

    expect(stagesOf(state, 'ship')).toEqual(['c_flip'])
    expect(readPipeline(state, 'hero')?.problems).toEqual([
      'The stage Flip is a stage of the pipeline of assets/ship.png too.',
    ])
  })

  it('gives the asset ID for an asset with no path', () => {
    expect(refused(two({}))).toEqual([[], ['The stage Flip is a stage of the pipeline of hero too.']])
  })

  it('does not give a stage to a pipeline whose asset is gone', () => {
    const state = stateOf(
      [imageAsset('ship')],
      [
        pipelineEntity('e_gone', flip(), { ...listing(['c_flip'], { target: 'c_gone' }), id: 'c_gone_result' }),
        pipelineEntity('e_1', listing(['c_flip'])),
      ],
    )

    expect(refused(state)).toEqual([['c_flip'], []])
  })
})

describe('the view of the pipeline component', () => {
  it('gives the values of a run', () => {
    const state = shipOf(
      [
        file({ output: [item('h1')] }),
        listing(['c_file'], {
          input: [item('h1')],
          output: [item('h2', 2, 1)],
          runs: [item('h2', 2, 1)],
          problem: 'The asset of this pipeline is gone.',
          spent: 0.5,
        }),
      ],
      { c_result: { status: 'working', progress: 'half' } },
    )

    expect(read(state).result).toEqual({
      component: 'c_result',
      outOfDate: true,
      codeChanged: false,
      status: 'working',
      progress: 'half',
      problem: 'The asset of this pipeline is gone.',
      input: [{ image: 'h1', label: 'File 1.1', notes: { run: 1, number: 1 } }],
      output: [{ image: 'h2', label: 'Result 2.1', notes: { run: 2, number: 1 } }],
      runs: [{ image: 'h2', label: 'Result 2.1', notes: { run: 2, number: 1 } }],
      spent: 0.5,
    })
  })

  it('labels the picture of the first run Result 1.1', async () => {
    const shown = read(shipOf([await ran(result(), [{ image: Uint8Array.of(7) }])])).result

    expect(labels(shown.output)).toEqual([['Result 1.1', 'h7']])
  })

  it('gives size, blank, and pick of the pipeline component', () => {
    const view = read(shipOf([result({ width: 16, height: 8, blank: '#00ff00', pick: 'h2' })]))

    expect(view).toMatchObject({ size: { width: 16, height: 8 }, blank: '#00ff00', pick: 'h2' })
  })

  it('gives the color #ff00ff, no size, and no pick with no values', () => {
    const view = read(shipOf([result()]))

    expect(view.blank).toBe('#ff00ff')
    expect(view.size).toEqual({})
    expect(view).not.toHaveProperty('pick')
  })

  it('does not read the size of the component of the product', () => {
    const view = read(shipOf([result()], {}, { width: 16, height: 16 }))

    expect(view.size).toEqual({})
  })
})

/**
 * The state with other values of one stage type.
 */
const retyped = (state: PipelineState, type: string, values: Partial<StageType>): PipelineState => ({
  ...state,
  stageTypes: state.stageTypes.map((held) => (held.componentType === type ? { ...held, ...values } : held)),
})

describe('each stage type has the standard fields', () => {
  const without = (state: PipelineState, label: string, type = 'string'): PipelineState => ({
    ...state,
    workbench: {
      ...state.workbench,
      definitions: workbenchDefinitions.map((definition) =>
        definition.id !== FLIP_TYPE ?
          definition
        : {
            ...definition,
            fields: definition.fields.flatMap((field) =>
              field.label !== label ? [field]
              : type === 'string' ? []
              : [{ ...field, type: 'string' as const }],
            ),
          },
      ),
    },
  })

  it('skips a stage of a type with a missing field, and gives the problem one time', () => {
    const state = shipOf([flip(), { ...flip(), id: 'c_flip2' }, listing(['c_flip', 'c_flip2'])])

    expect(read(without(state, 'runs')).stages).toEqual([])
    expect(read(without(state, 'runs')).problems).toEqual([
      'The stage type Flip has no field "runs" of the type image-list.',
    ])
  })

  it('gives the problem of a field of a different type', () => {
    expect(read(without(shipOf([flip(), listing(['c_flip'])]), 'spent', 'other')).problems).toEqual([
      'The stage type Flip has no field "spent" of the type number.',
    ])
  })

  it('gives the problem of a missing field of the type Pipeline', () => {
    const state = shipOf([result()])
    const definitions = state.workbench.definitions.map((definition) =>
      definition.id === PIPELINE_TYPE ?
        { ...definition, fields: definition.fields.filter((field) => field.label !== 'runs') }
      : definition,
    )

    expect(read({ ...state, workbench: { ...state.workbench, definitions } }).problems).toEqual([
      'The stage type Pipeline has no field "runs" of the type image-list.',
    ])
  })

  const bare = (state: PipelineState, componentType = FLIP_TYPE): PipelineState => ({
    ...state,
    stageTypes: state.stageTypes.filter((type) => type.componentType !== componentType),
  })

  it('gives a component as a stage for a type whose script has no key stage', () => {
    const { props } = stageTypeOf(FLIP_TYPE)
    const files = {
      'Flip.script.json': JSON.stringify({ componentType: FLIP_TYPE, props }),
      'Flip.ts': 'export default {}\n',
    }
    const [type] = stageTypesOf(files, workbenchDefinitions, false)
    const state = bare(shipOf([flip({ axis: 'x' }), listing(['c_flip'])]))

    const view = read({ ...state, stageTypes: [...state.stageTypes, type] })

    expect(view.stages.map((shown) => [shown.component, shown.cost])).toEqual([['c_flip', false]])
    expect(view.stages[0].settings.map((setting) => setting.name)).toEqual(['axis'])
    expect(view.problems).toEqual([])
  })

  it('skips a component whose type has no script', () => {
    const view = read(bare(shipOf([flip({ name: 'Flip' }), listing(['c_flip'])])))

    expect(view.stages).toEqual([])
    expect(view.problems).toEqual(['The stage Flip has no stage type. Its script is gone.'])
  })

  it('gives the problem of each stage of a type with no script, by its name', () => {
    const state = shipOf([
      flip({ name: 'Left' }),
      { ...flip({ name: 'Right' }), id: 'c_flip2' },
      listing(['c_flip', 'c_flip2']),
    ])

    expect(read(bare(state)).problems).toEqual([
      'The stage Left has no stage type. Its script is gone.',
      'The stage Right has no stage type. Its script is gone.',
    ])
  })

  it('gives one problem for an item with a missing field and no script', () => {
    expect(read(bare(without(shipOf([flip(), listing(['c_flip'])]), 'runs'))).problems).toEqual([
      'The stage type Flip has no field "runs" of the type image-list.',
    ])
  })

  it('gives each other field that state does not name as a setting', () => {
    const state = retyped(shipOf([flip({ axis: 'x' }), listing(['c_flip'])]), FLIP_TYPE, { stage: { state: [] } })

    expect(stageOf(state, 'c_flip').settings).toEqual([
      { field: stageTypeOf(FLIP_TYPE).props.axis, name: 'axis', type: 'string', value: 'x' },
    ])
    expect(stageOf(retyped(state, FLIP_TYPE, { stage: { state: ['axis'] } }), 'c_flip').settings).toEqual([])
  })
})

describe('the view of a stage', () => {
  it('has no key state for a stage type with no state fields', () => {
    const view = read(shipOf([file(), listing(['c_file'])]))

    expect(view.stages[0]).not.toHaveProperty('state')
  })

  it('gives the values of the stage and of its type', () => {
    const state = shipOf([
      { ...generate({ problem: 'One picture is not there.', spent: 0.25 }), enabled: false },
      file(),
      listing(['c_generate', 'c_file']),
    ])

    expect(stageOf(state, 'c_generate')).toMatchObject({
      type: GENERATE_TYPE,
      typeLabel: 'Generate',
      name: 'Generate',
      builtIn: false,
      cost: true,
      enabled: false,
      status: 'idle',
      problem: 'One picture is not there.',
      spent: 0.25,
      input: [],
      output: [],
      runs: [],
    })
    expect(stageOf(state, 'c_file')).toMatchObject({ builtIn: true, cost: false, enabled: true, spent: 0 })
    expect(stageOf(state, 'c_file')).not.toHaveProperty('problem')
    expect(stageOf(state, 'c_file')).not.toHaveProperty('error')
    expect(stageOf(state, 'c_file')).not.toHaveProperty('progress')
    expect(stageOf(state, 'c_generate')).not.toHaveProperty('run')
    expect(stageOf(state, 'c_generate')).not.toHaveProperty('price')
  })

  it.each([
    ['a secret and a price', true, 0.02],
    ['a price and no secret', false, 0.02],
    ['a secret and the price 0', true, 0],
  ])('gives cost from the secret and price from the sidecar, with %s', (_, cost, price) => {
    const state = retyped(shipOf([generate(), listing(['c_generate'])]), GENERATE_TYPE, {
      cost,
      stage: { cost: price },
    })

    expect(stageOf(state, 'c_generate')).toMatchObject({ cost, price })
  })

  it('gives the status, the progress, and the error of the task', () => {
    const state = shipOf([flip(), listing(['c_flip'])], {
      c_flip: { status: 'working', progress: 'half' },
      c_result: { status: 'failed', error: 'No.' },
    })

    expect(stageOf(state, 'c_flip')).toMatchObject({ status: 'working', progress: 'half' })
    expect(read(state).result).toMatchObject({ status: 'failed', error: 'No.' })
  })
})

/**
 * The component with the writes of one run of `stage()`, whose `make` gives the pictures. `put` gives `h<first byte>`.
 */
const ran = async (component: Component, pictures: readonly MadePicture[]): Promise<Component> => {
  const { props, stage: sidecar, code } = stageTypeOf(component.type)
  const values = Object.fromEntries(Object.entries(props).map(([name, id]) => [name, component.fields[id]]))
  const context = {
    sidecar: { props: Object.keys(props), stage: sidecar, code },
    event: { type: 'run', values: {} },
    bytes: { put: (data: Uint8Array) => Promise.resolve(`h${String(data[0])}`) },
  }
  const run = stage(() => ({ pictures })).run as unknown as (
    given: typeof values,
    fake: typeof context,
  ) => Promise<Record<string, FieldValue | undefined>>
  const writes = Object.entries(await run(values, context)).filter(([, value]) => value !== undefined)
  return withValues(component, Object.fromEntries(writes) as Record<string, FieldValue>)
}

const labels = (pictures: readonly { label?: string; image: string }[]) =>
  pictures.map(({ label, image }) => [label, image])

describe('a picture has a label', () => {
  it('names the second picture of the third run', async () => {
    const before = generate({ run: 2 })

    const shown = stageOf(
      shipOf([await ran(before, [{ image: Uint8Array.of(7) }, { image: Uint8Array.of(8) }]), listing(['c_generate'])]),
      'c_generate',
    )

    expect(labels(shown.output)).toEqual([
      ['Generate 3.1', 'h7'],
      ['Generate 3.2', 'h8'],
    ])
    expect(labels(shown.runs)).toEqual(labels(shown.output))
  })

  it('keeps the label of a picture that a later run makes again', async () => {
    const before = flip({ run: 1, runs: [item('h7', 1, 1)] })

    const shown = stageOf(shipOf([await ran(before, [{ image: Uint8Array.of(7) }]), listing(['c_flip'])]), 'c_flip')

    expect(labels(shown.runs)).toEqual([['Flip 1.1', 'h7']])
    expect(shown.output).toEqual(shown.runs)
  })

  it('names a picture of the input with the enabled stage before', () => {
    const state = shipOf([
      file(),
      flip({ name: 'Flip 2' }),
      { ...generate(), enabled: false },
      listing(['c_file', 'c_flip', 'c_generate'], { input: [item('h7', 3, 2)] }),
    ])

    expect(labels(read(state).result.input)).toEqual([['Flip 2 3.2', 'h7']])
    expect(read(state).result.input[0].notes).toEqual({ run: 3, number: 2 })
  })

  it('gives no label to a picture with no run and number', () => {
    const state = shipOf([file({ output: [{ image: 'h7', notes: {} }] }), listing(['c_file'])])

    expect(stageOf(state, 'c_file').output).toEqual([{ image: 'h7', notes: {} }])
  })
})

describe('an image asset has an image type', () => {
  it('gives no active picture for an asset with no value', () => {
    const view = read(stateOf([imageAsset('ship')], [pipelineEntity('e_1', result())]))

    expect(view).not.toHaveProperty('active')
  })

  it('gives no pipeline for an asset with no image type', () => {
    const sound = {
      id: 'ship',
      enabled: true,
      components: [{ id: 'c_ship', type: SOUND_TYPE, enabled: true, fields: {} }],
    }
    const state = stateOf([sound], [pipelineEntity('e_1', result())])

    expect(readPipeline(state, 'ship')).toBeUndefined()
  })
})

describe('the mark of a stage tells if it is out of date', () => {
  const outOfDate = (components: Component[]) => {
    const view = read(shipOf(components))
    return [...view.stages.map((shown) => shown.outOfDate), view.result.outOfDate]
  }

  it('is out of date after a changed setting, and not after the old value', () => {
    const current = made(flip({ axis: 'x' }))
    const last = made(listing(['c_flip']))

    expect(outOfDate([current, last])).toEqual([false, false])
    expect(outOfDate([withValues(current, { axis: 'y' }), last])).toEqual([true, false])
    expect(outOfDate([withValues(current, { axis: 'x' }), last])).toEqual([false, false])
  })

  it('is out of date with no run', () => {
    expect(outOfDate([result()])).toEqual([true])
  })

  it('is out of date for a pipeline component after a change of the list', () => {
    expect(outOfDate([withValues(made(listing(['c_flip'])), { stages: [] })])).toEqual([true])
  })

  it('does not change for a field of state', () => {
    expect(outOfDate([withValues(made(result()), { pushed: 'h9' })])).toEqual([false])
  })

  it.each([
    ['the size', { width: 8, height: 4 }],
    ['the color', { blank: '#00ff00' }],
    ['the pick', { pick: 'h2' }],
  ])('is out of date for a pipeline component after a change of %s', (_, values) => {
    expect(outOfDate([withValues(made(result()), values)])).toEqual([true])
  })

  it('does not change for a size of the component of the product', () => {
    expect(read(shipOf([made(result())], {}, { width: 8, height: 8 })).result.outOfDate).toBe(false)
  })
})

describe('codeChanged tells that only the code part of the source hash differs', () => {
  it('is true for a pipeline component after a change of the code of its type', () => {
    const state = retyped(shipOf([made(result())]), PIPELINE_TYPE, { code: 'fnv1a64-new' })

    expect(read(state).result).toMatchObject({ outOfDate: true, codeChanged: true })
  })

  const view = (component: Component, code?: string) => {
    const state = shipOf([component, made(listing(['c_flip']))])
    const shown = stageOf(code === undefined ? state : retyped(state, FLIP_TYPE, { code }), 'c_flip')
    return [shown.outOfDate, shown.codeChanged]
  }
  const current = made(flip({ axis: 'x', input: [item('h1')] }))

  it('is false for a current stage', () => {
    expect(view(current)).toEqual([false, false])
  })

  it('is true after a change of the code of the type', () => {
    expect(view(current, 'fnv1a64-new')).toEqual([true, true])
  })

  it.each([
    ['a setting', { axis: 'y' }],
    ['the input', { input: [item('h2')] }],
  ])('is false after a change of %s, also with a change of the code', (_, values) => {
    expect(view(withValues(current, values))).toEqual([true, false])
    expect(view(withValues(current, values), 'fnv1a64-new')).toEqual([true, false])
  })

  it('is false for a stage with no run', () => {
    expect(view(flip())).toEqual([true, false])
  })
})

describe('a pipeline is settled when no stage waits for a run', () => {
  const current = (stages: readonly string[] = ['c_file']) => {
    const source = made(file({ output: [item('h1')] }))
    return [source, made(listing(stages, { input: [item('h1')] }))] as const
  }
  const settled = (components: readonly Component[], tasks?: unknown) => read(shipOf([...components], tasks)).settled
  // A task entry holds a JSON copy: its props have no key for an unset value.
  const entryOf = (component: Component, status = 'failed') => {
    const { props } = stageTypeOf(component.type)
    return JSON.parse(
      JSON.stringify({
        status,
        error: 'No.',
        digest: 'd1',
        event: { type: 'run', values: {} },
        props: Object.fromEntries(Object.entries(props).map(([name, id]) => [name, component.fields[id]])),
      }),
    ) as unknown
  }

  it('is settled when each stage is current', () => {
    expect(settled(current())).toBe(true)
  })

  it.each(['c_file', 'c_result'])('is not settled while the task of %s works', (component) => {
    expect(settled(current(), { [component]: { status: 'working' } })).toBe(false)
  })

  it('is not settled while the task of a disabled stage works', () => {
    const [source, last] = current(['c_file', 'c_flip'])

    expect(settled([source, { ...flip(), enabled: false }, last], { c_flip: { status: 'working' } })).toBe(false)
  })

  it('is not settled when an input does not agree with the output before', () => {
    const [source] = current()

    expect(settled([source, made(listing(['c_file'], { input: [item('h2')] }))])).toBe(false)
    expect(settled([made(file({ input: [item('h2')] })), made(listing(['c_file']))])).toBe(false)
    expect(settled([made(result({ input: [item('h2')] }))])).toBe(false)
  })

  it('takes the input from the enabled stage before', () => {
    const [source, last] = current(['c_file', 'c_flip'])

    expect(settled([source, { ...flip({ input: [item('h3')] }), enabled: false }, last])).toBe(true)
  })

  describe.each([
    ['a stage', 0, 'c_file', { file: 'h2' }],
    ['the pipeline component', 1, 'c_result', { width: 8, height: 9 }],
  ] as const)('with %s that is out of date', (_, at, id, change) => {
    const changed = () => {
      const components = [...current()]
      const before = components[at]
      components[at] = withValues(before, change)
      return { components, before, after: components[at] }
    }

    it('is not settled with no task', () => {
      expect(settled(changed().components)).toBe(false)
    })

    it.each(['failed', 'interrupted'])('is settled when the run of its source hash is %s', (status) => {
      const { components, after } = changed()

      expect(settled(components, { [id]: entryOf(after, status) })).toBe(true)
    })

    it.each(['failed', 'interrupted'])(
      'is not settled when the run that is %s used a different script set',
      (status) => {
        const { components, after } = changed()
        const state = shipOf(components, { [id]: entryOf(after, status) })

        expect(read({ ...state, digest: 'd2' }).settled).toBe(false)
      },
    )

    it('is not settled when the run of a different source hash failed', () => {
      const { components, before } = changed()

      expect(settled(components, { [id]: entryOf(before) })).toBe(false)
    })
  })

  it('is settled when the failed task props have no key for an unset setting', () => {
    const [source, last] = current(['c_file', 'c_flip'])
    const unset = flip({ input: [item('h1')], output: [item('h1')] })

    expect(settled([source, unset, last], { c_flip: entryOf(unset) })).toBe(true)
  })

  it('is settled when only a stage with a secret is out of date', () => {
    expect(settled([generate(), made(listing(['c_generate']))])).toBe(true)
  })

  it('is not settled when a stage with a price and no secret is out of date', () => {
    const state = retyped(shipOf([generate(), made(listing(['c_generate']))]), GENERATE_TYPE, {
      cost: false,
      stage: { cost: 2 },
    })

    expect(read(state).settled).toBe(false)
  })

  it('is settled when only a disabled stage is out of date', () => {
    expect(settled([{ ...flip(), enabled: false }, made(listing(['c_flip']))])).toBe(true)
  })
})

describe('fileStageOf', () => {
  it('gives the file field of the File stage that is first in the list', () => {
    const state = shipOf([flip(), listing(['c_file', 'c_flip']), file()])
    expect(fileStageOf(state.product, state.workbench, 'ship')).toEqual({
      component: 'c_file',
      field: FILE_FIELDS.file,
    })
  })

  it('gives no value when the first stage is not a File stage', () => {
    const state = shipOf([flip(), listing(['c_flip', 'c_file']), file()])
    expect(fileStageOf(state.product, state.workbench, 'ship')).toBeUndefined()
  })

  it('gives no value for an empty list and for an asset with no pipeline', () => {
    const state = shipOf([listing([])])
    expect(fileStageOf(state.product, state.workbench, 'ship')).toBeUndefined()
    expect(fileStageOf(state.product, state.workbench, 'other')).toBeUndefined()
  })
})
