import { validateModel, type Component, type FieldValue, type Model } from '@thrashplay/wishem-core'
import { stage, type MadePicture } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import {
  builtInDefinitions,
  FILE_TYPE,
  imageType,
  readPipeline,
  readPipelines,
  RESULT_TYPE,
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

  it('give Result the standard fields, target, pick, pushed, and sized', () => {
    expect(labelsOf(RESULT_TYPE)).toEqual([
      ...STANDARD,
      ['target', 'component'],
      ['pick', 'string'],
      ['pushed', 'string'],
      ['sized', 'string'],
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
  stageComponent(RESULT_TYPE, 'c_result', { name: 'Result', target: 'c_ship', ...values })
const file = (values: Record<string, FieldValue> = {}) =>
  stageComponent(FILE_TYPE, 'c_file', { name: 'File', file: 'h1', ...values })
const flip = (values: Record<string, FieldValue> = {}) =>
  stageComponent(FLIP_TYPE, 'c_flip', { name: 'Flip', ...values })
const generate = (values: Record<string, FieldValue> = {}) =>
  stageComponent(GENERATE_TYPE, 'c_generate', { name: 'Generate', ...values })

/**
 * The state of one pipeline of the asset `ship` with the stages.
 */
const shipOf = (stages: Component[], tasks?: unknown, size: { width?: number; height?: number } = {}) =>
  stateOf([imageAsset('ship', { bytes: 'h1', ...size })], [pipelineEntity('e_1', ...stages)], tasks)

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
  it('gives the stages of the pipeline of an asset in the order of the components', () => {
    const view = read(shipOf([file(), result()]))

    expect(view).toMatchObject({ asset: 'ship', target: 'c_ship', entity: 'e_1', active: 'h1', problems: [] })
    expect(view.stages.map((shown) => shown.typeLabel)).toEqual(['File', 'Result'])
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
    ['no result stage', [file()]],
    ['a disabled result stage', [file(), { ...result(), enabled: false }]],
    ['two result stages', [result(), { ...result(), id: 'c_other' }]],
  ])('is not an entity with %s', (_, stages) => {
    expect(readPipeline(shipOf(stages), 'ship')).toBeUndefined()
  })

  it('has no stage for a component whose type is not a stage type', () => {
    const other = { id: 'c_other', type: 'ct_other', enabled: true, fields: {} }

    expect(read(shipOf([other, result()])).stages.map((shown) => shown.component)).toEqual(['c_result'])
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

  it('gives the problem of a missing field one time', () => {
    const state = shipOf([flip(), { ...flip(), id: 'c_flip2' }, result()])

    expect(read(without(state, 'runs')).problems).toEqual([
      'The stage type Flip has no field "runs" of the type image-list.',
    ])
  })

  it('gives the problem of a field of a different type', () => {
    expect(read(without(shipOf([flip(), result()]), 'spent', 'other')).problems).toEqual([
      'The stage type Flip has no field "spent" of the type number.',
    ])
  })

  it('gives each other field that state does not name as a setting, and not the target of the result stage', () => {
    const state = shipOf([result({ pick: 'h2', pushed: 'h1', sized: '' })])

    expect(stageOf(state, 'c_result').settings).toEqual([
      { field: stageTypeOf(RESULT_TYPE).props.pick, name: 'pick', type: 'string', value: 'h2' },
    ])
  })
})

describe('the view of a stage', () => {
  it('gives the values of the stage and of its type', () => {
    const state = shipOf([
      { ...generate({ problem: 'One picture is not there.', spent: 0.25 }), enabled: false },
      result(),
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
    expect(stageOf(state, 'c_result')).toMatchObject({ builtIn: true, cost: false, enabled: true, spent: 0 })
    expect(stageOf(state, 'c_result')).not.toHaveProperty('problem')
    expect(stageOf(state, 'c_result')).not.toHaveProperty('error')
    expect(stageOf(state, 'c_result')).not.toHaveProperty('progress')
    expect(stageOf(state, 'c_generate')).not.toHaveProperty('run')
    expect(stageOf(state, 'c_generate')).not.toHaveProperty('price')
  })

  it.each([
    ['a secret and a price', true, 0.02],
    ['a price and no secret', false, 0.02],
    ['a secret and the price 0', true, 0],
  ])('gives cost from the secret and price from the sidecar, with %s', (_, cost, price) => {
    const state = retyped(shipOf([generate(), result()]), GENERATE_TYPE, { cost, stage: { cost: price } })

    expect(stageOf(state, 'c_generate')).toMatchObject({ cost, price })
  })

  it('gives the status, the progress, and the error of the task', () => {
    const state = shipOf([flip(), result()], {
      c_flip: { status: 'working', progress: 'half' },
      c_result: { status: 'failed', error: 'No.' },
    })

    expect(stageOf(state, 'c_flip')).toMatchObject({ status: 'working', progress: 'half' })
    expect(stageOf(state, 'c_result')).toMatchObject({ status: 'failed', error: 'No.' })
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
      shipOf([await ran(before, [{ image: Uint8Array.of(7) }, { image: Uint8Array.of(8) }]), result()]),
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

    const shown = stageOf(shipOf([await ran(before, [{ image: Uint8Array.of(7) }]), result()]), 'c_flip')

    expect(labels(shown.runs)).toEqual([['Flip 1.1', 'h7']])
    expect(shown.output).toEqual(shown.runs)
  })

  it('names a picture of the input with the enabled stage before', () => {
    const state = shipOf([
      file(),
      flip({ name: 'Flip 2' }),
      { ...generate(), enabled: false },
      result({ input: [item('h7', 3, 2)] }),
    ])

    expect(labels(stageOf(state, 'c_result').input)).toEqual([['Flip 2 3.2', 'h7']])
    expect(stageOf(state, 'c_result').input[0].notes).toEqual({ run: 3, number: 2 })
  })

  it('gives no label to a picture with no run and number', () => {
    const state = shipOf([file({ output: [{ image: 'h7', notes: {} }] }), result()])

    expect(stageOf(state, 'c_file').output).toEqual([{ image: 'h7', notes: {} }])
  })
})

describe('an image asset has an image type and a size', () => {
  it('gives the size of the asset', () => {
    expect(read(shipOf([result()], {}, { width: 16, height: 16 })).size).toEqual({ width: 16, height: 16 })
  })

  it('gives no size and no active picture for an asset with no values', () => {
    const view = read(stateOf([imageAsset('ship')], [pipelineEntity('e_1', result())]))

    expect(view.size).toEqual({})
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
  const outOfDate = (stages: Component[], size = {}) =>
    read(shipOf(stages, {}, size)).stages.map((shown) => shown.outOfDate)

  it('is out of date after a changed setting, and not after the old value', () => {
    const current = made(flip({ axis: 'x' }))

    expect(outOfDate([current, made(result())])).toEqual([false, false])
    expect(outOfDate([withValues(current, { axis: 'y' }), made(result())])).toEqual([true, false])
    expect(outOfDate([withValues(current, { axis: 'x' }), made(result())])).toEqual([false, false])
  })

  it('is out of date with no run', () => {
    expect(outOfDate([result()])).toEqual([true])
  })

  it('does not change for a field of state', () => {
    expect(outOfDate([withValues(made(result()), { pushed: 'h9' })])).toEqual([false])
  })

  it('is out of date for a result stage whose sized is not the size of the asset', () => {
    const size = { width: 8, height: 4 }

    expect(outOfDate([withValues(made(result()), { sized: '8x4' })], size)).toEqual([false])
    expect(outOfDate([withValues(made(result()), { sized: '8x8' })], size)).toEqual([true])
    expect(outOfDate([made(result())], size)).toEqual([true])
    expect(outOfDate([withValues(made(result()), { sized: '8x4' })])).toEqual([true])
    expect(outOfDate([withValues(made(result()), { sized: '' })], { width: 8 })).toEqual([false])
  })
})

describe('codeChanged tells that only the code part of the source hash differs', () => {
  const view = (component: Component, code?: string) => {
    const state = shipOf([component, made(result())])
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

describe('a pipeline is settled when no rule is open', () => {
  const current = () => {
    const source = made(file({ output: [item('h1')] }))
    return [source, made(result({ input: [item('h1')] }))]
  }
  const settled = (stages: Component[], tasks?: unknown, size?: { width?: number; height?: number }) =>
    read(shipOf(stages, tasks, size)).settled
  // A task entry holds a JSON copy: its props have no key for an unset value.
  const failedEntry = (component: Component, values: Record<string, string> = {}) => {
    const { props } = stageTypeOf(component.type)
    return JSON.parse(
      JSON.stringify({
        status: 'failed',
        error: 'No.',
        event: { type: 'run', values },
        props: Object.fromEntries(Object.entries(props).map(([name, id]) => [name, component.fields[id]])),
      }),
    ) as unknown
  }

  it('is settled when each stage is current', () => {
    expect(settled(current())).toBe(true)
  })

  it('is not settled during a run', () => {
    expect(settled(current(), { c_file: { status: 'working' } })).toBe(false)
  })

  it('is not settled when an input does not agree with the output before', () => {
    const [source] = current()

    expect(settled([source, made(result({ input: [item('h2')] }))])).toBe(false)
    expect(settled([made(file({ input: [item('h2')] })), made(result())])).toBe(false)
  })

  it('takes the input from the enabled stage before', () => {
    const [source, last] = current()

    expect(settled([source, { ...flip({ input: [item('h3')] }), enabled: false }, last])).toBe(true)
  })

  it('is not settled when a stage with no secret is out of date', () => {
    const [source, last] = current()

    expect(settled([withValues(source, { file: 'h2' }), last])).toBe(false)
  })

  it('is settled when the run of the mark of an out of date stage failed', () => {
    const [source, last] = current()
    const changed = withValues(source, { file: 'h2' })

    expect(settled([changed, last], { c_file: failedEntry(changed) })).toBe(true)
  })

  it('is not settled when the run of a different mark failed', () => {
    const [source, last] = current()

    expect(settled([withValues(source, { file: 'h2' }), last], { c_file: failedEntry(source) })).toBe(false)
  })

  it('is not settled when the task of the mark was interrupted', () => {
    const [source, last] = current()
    const changed = withValues(source, { file: 'h2' })
    const entry = { ...(failedEntry(changed) as object), status: 'interrupted' }

    expect(settled([changed, last], { c_file: entry })).toBe(false)
  })

  it('is settled when the failed task props have no key for an unset setting', () => {
    const [source, last] = current()
    const unset = flip({ input: [item('h1')], output: [item('h1')] })

    expect(settled([source, unset, last], { c_flip: failedEntry(unset) })).toBe(true)
  })

  it('is settled when an other stage than the result failed and the asset has a size', () => {
    const [source, last] = current()
    const changed = withValues(source, { file: 'h2' })
    const sized = withValues(last, { sized: '8x9' })

    expect(settled([changed, sized], { c_file: failedEntry(changed) }, { width: 8, height: 9 })).toBe(true)
  })

  describe('a result stage whose sized is not the size of the asset', () => {
    const size = { width: 8, height: 9 }
    const resized = () => {
      const [source, last] = current()
      return [source, withValues(last, { sized: '8x8' })] as const
    }
    const afterFailure = (values: Record<string, string>, assetSize: typeof size | undefined = size) => {
      const [source, last] = resized()
      return settled([source, last], { c_result: failedEntry(last, values) }, assetSize)
    }

    it('is not settled with no failed run', () => {
      const [source, last] = resized()

      expect(settled([source, last], {}, size)).toBe(false)
    })

    it('is settled when its run failed at the current size', () => {
      expect(afterFailure({ size: '8x9' })).toBe(true)
    })

    it('is not settled when its run failed at an earlier size', () => {
      expect(afterFailure({ size: '8x8' })).toBe(false)
    })

    it('is not settled when its failed run has no value size', () => {
      expect(afterFailure({})).toBe(false)
    })

    it('counts a failed run with no value size as the empty size', () => {
      const [source, last] = resized()

      expect(settled([source, last], { c_result: failedEntry(last) })).toBe(true)
    })
  })

  describe('a result stage that is out of date at the current size', () => {
    const size = { width: 8, height: 9 }
    const afterFailure = (values: Record<string, string>) => {
      const [source, last] = current()
      const changed = withValues(last, { input: [item('h1')], sized: '8x9', made: 'old' })
      return settled([source, changed], { c_result: failedEntry(changed, values) }, size)
    }

    it('is settled when its run failed at the current size', () => {
      expect(afterFailure({ size: '8x9' })).toBe(true)
    })

    it('is not settled when its run failed at an earlier size', () => {
      expect(afterFailure({ size: '8x8' })).toBe(false)
    })
  })

  it('is settled when only a stage with a secret is out of date', () => {
    expect(settled([generate(), made(result())])).toBe(true)
  })

  it('is not settled when a stage with a price and no secret is out of date', () => {
    const state = retyped(shipOf([generate(), made(result())]), GENERATE_TYPE, { cost: false, stage: { cost: 2 } })

    expect(read(state).settled).toBe(false)
  })

  it('is settled when only a disabled stage is out of date', () => {
    expect(settled([{ ...flip(), enabled: false }, made(result())])).toBe(true)
  })
})
