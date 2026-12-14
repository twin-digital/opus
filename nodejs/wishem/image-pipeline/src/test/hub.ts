import {
  createAssetFilesPart,
  createStore,
  newPropMap,
  PRODUCT_ASSET_FILES_ID,
  TASKS_ID,
  TASKS_STOP,
  type Component,
  type ComponentTypeDefinition,
  type FieldType,
  type FieldValue,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import { createHub, InputRefusedError, type Input, type ModelSubsystem, type Port } from '@thrashplay/wishem-hub'
import { SEND_INPUT, type PropValue, type StageSidecar } from '@thrashplay/wishem-scripts'
import { builtInDefinitions } from '../definitions.js'
import { FILE_FIELDS, FILE_TYPE, RESULT_FIELDS, RESULT_TYPE } from '../ids.js'
import { componentMark, propsMark } from '../mark.js'
import { readPipeline, type PipelineState } from '../read.js'
import { attachPipelines } from '../reconciler.js'
import { STANDARD_FIELDS, type StageType } from '../stage-types.js'

/**
 * A valid ID of the store from a kind and a number.
 */
export const uid = (prefix: 'ct' | 'fld' | 'e' | 'a' | 'c', number: number): Id =>
  `${prefix}_00000000-0000-4000-8000-${number.toString(16).padStart(12, '0')}`

const pictures: string[] = []

/**
 * A content hash for a name. One name gives one hash.
 */
export const picture = (name: string): string => {
  const index = pictures.includes(name) ? pictures.indexOf(name) : pictures.push(name) - 1
  return `sha256-${index.toString(16).padStart(64, '0')}`
}

export const IMAGE_TYPE = uid('ct', 1)
export const FLIP_TYPE = uid('ct', 2)
export const GENERATE_TYPE = uid('ct', 3)
export const PICK_TYPE = uid('ct', 4)

export const BYTES_FIELD = uid('fld', 1)
export const WIDTH_FIELD = uid('fld', 2)
export const HEIGHT_FIELD = uid('fld', 3)

const imageDefinition: ComponentTypeDefinition = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [
    { id: BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: WIDTH_FIELD, label: 'width', type: 'number' },
    { id: HEIGHT_FIELD, label: 'height', type: 'number' },
  ],
}

const stageDefinition = (id: Id, label: string, first: number): ComponentTypeDefinition => ({
  id,
  label,
  fields: [...STANDARD_FIELDS, { name: 'axis', type: 'string' as FieldType }].map(({ name, type }, index) => ({
    id: uid('fld', first + index),
    label: name,
    type,
  })),
})

const workbenchDefinitions: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  stageDefinition(FLIP_TYPE, 'Flip', 100),
  stageDefinition(GENERATE_TYPE, 'Generate', 200),
  stageDefinition(PICK_TYPE, 'Pick', 300),
]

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
  }
}

/**
 * `Generate` and `Pick` cost money.
 */
export const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, {}),
  stageType(RESULT_TYPE, { state: ['pushed', 'sized'] }),
  stageType(FLIP_TYPE, { each: true }),
  stageType(GENERATE_TYPE, { cost: 0.02 }, true),
  stageType(PICK_TYPE, {}, true),
]

const typeOf = (componentType: Id): StageType =>
  stageTypes.find((type) => type.componentType === componentType) as StageType

/**
 * The ID of the field of a stage type by its prop name.
 */
export const fieldOf = (componentType: Id, name: string): Id => typeOf(componentType).props[name]

export const stageComponent = (
  type: Id,
  id: Id,
  values: Readonly<Record<string, FieldValue>> = {},
  enabled = true,
): Component => ({
  id,
  type,
  enabled,
  fields: Object.fromEntries(Object.entries(values).map(([name, value]) => [fieldOf(type, name), value])),
})

/**
 * The component as its last successful run left it: not out of date.
 */
export const made = (component: Component): Component => {
  const type = typeOf(component.type)
  return {
    ...component,
    fields: { ...component.fields, [type.props.made]: componentMark(component, type) },
  }
}

export const item = (image: string): ImageItem => ({ image, notes: { run: 1, number: 1 } })

/**
 * The number of the asset of a test, and the IDs of the things of its pipeline.
 */
export const shipIds = {
  asset: uid('a', 1),
  target: uid('c', 1),
  entity: uid('e', 1),
  first: uid('c', 2),
  second: uid('c', 3),
  third: uid('c', 4),
  result: uid('c', 9),
}

export const imageAsset = (
  asset: Id,
  target: Id,
  values: { bytes?: string; width?: number; height?: number } = {},
) => ({
  id: asset,
  enabled: true,
  components: [
    {
      id: target,
      type: IMAGE_TYPE,
      enabled: true,
      fields: {
        ...(values.bytes === undefined ? {} : { [BYTES_FIELD]: values.bytes }),
        ...(values.width === undefined ? {} : { [WIDTH_FIELD]: values.width }),
        ...(values.height === undefined ? {} : { [HEIGHT_FIELD]: values.height }),
      },
    },
  ],
})

export const resultStage = (values: Readonly<Record<string, FieldValue>> = {}): Component =>
  stageComponent(RESULT_TYPE, shipIds.result, { name: 'Result', target: shipIds.target, ...values })

/**
 * The stages of a current pipeline of `ship` with the stage `File` and the result stage, for the picture `name`.
 */
export const fileAndResult = (name: string): Component[] => {
  const items = [item(picture(name))]
  return [
    made(
      stageComponent(FILE_TYPE, shipIds.first, {
        name: 'File',
        file: picture(name),
        output: items,
        runs: items,
        run: 1,
      }),
    ),
    made(resultStage({ input: items, output: items, run: 1, pushed: picture(name), sized: '' })),
  ]
}

export interface Ship {
  readonly stages: Component[]
  readonly bytes?: string
  readonly width?: number
  readonly height?: number
}

const shipModels = ({ stages, ...values }: Ship) => ({
  product: {
    definitions: [imageDefinition],
    entities: [],
    assets: [imageAsset(shipIds.asset, shipIds.target, values)],
  } satisfies Model,
  workbench: {
    definitions: [...workbenchDefinitions],
    entities: [{ id: shipIds.entity, enabled: true, components: stages }],
    assets: [],
  } satisfies Model,
})

export const emptyModels = () => ({
  product: { definitions: [imageDefinition], entities: [], assets: [] } as Model,
  workbench: { definitions: [...workbenchDefinitions], entities: [], assets: [] } as Model,
})

const TEST_RESULT = 'test/result'
const SEND_LIMIT = 100

interface Entry {
  readonly status: 'idle' | 'working' | 'failed'
  readonly error: string | null
  readonly event: { readonly type: string; readonly values: Readonly<Record<string, PropValue>> }
  readonly props: Readonly<Record<string, PropValue>>
}

type Tasks = Readonly<Record<Id, Entry>>

const componentOf = (model: Model, id: Id): Component | undefined =>
  model.entities.flatMap((entity) => entity.components).find((component) => component.id === id)

const refuse = (message: string) => new InputRefusedError([{ message }])

/**
 * The part `tasks` of the fake task runner. It keeps the props and the values of a run as the real part does.
 */
const createFakeTasks = (refused: ReadonlySet<Id>): ModelSubsystem<Tasks> => ({
  id: TASKS_ID,
  inputs: [SEND_INPUT, TEST_RESULT, TASKS_STOP],
  initial: {},
  apply: (part, input, context) => {
    const payload = input.payload as { component: Id; name?: string; values?: Entry['event']['values']; error?: string }
    const id = payload.component
    const held = part[id] as Entry | undefined
    if (input.type === SEND_INPUT) {
      const component = componentOf(context.read().store as Model, id)
      if (component === undefined || refused.has(component.type)) {
        throw refuse(`The component ${id} has no script.`)
      }
      if (held?.status === 'working') {
        throw refuse(`The task of the component ${id} is working.`)
      }
      const props = Object.fromEntries(
        Object.entries(typeOf(component.type).props).flatMap(([name, field]) =>
          Object.hasOwn(component.fields, field) ? [[name, component.fields[field] as PropValue]] : [],
        ),
      )
      const event = { type: payload.name as string, values: payload.values ?? {} }
      return { ...part, [id]: { status: 'working', error: null, event, props } }
    }
    if (held?.status !== 'working') {
      throw refuse(`The component ${id} has no working task.`)
    }
    const error = input.type === TASKS_STOP ? 'The task was stopped.' : (payload.error ?? null)
    return { ...part, [id]: { ...held, status: error === null ? 'idle' : 'failed', error } }
  },
})

export interface TestHubOptions {
  readonly ship?: Ship
  /**
   * The component types that the hub refuses to run.
   */
  readonly refused?: readonly Id[]
}

/**
 * A real hub with the stores `store` and `product`, the asset files of the product, and a fake task runner that answers
 * each `run` with a result. `attach` adds the reconciler with a fake `copyBytes`.
 */
export const createTestHub = ({ ship, refused = [] }: TestHubOptions = {}) => {
  const models = ship === undefined ? emptyModels() : shipModels(ship)
  const hub = createHub({
    subsystems: [
      createStore({ model: models.workbench }),
      createStore({ id: 'product', model: models.product }),
      createAssetFilesPart({ id: PRODUCT_ASSET_FILES_ID, paths: { [shipIds.asset]: ['assets/ship.png'] } }),
      createFakeTasks(new Set(refused)),
    ] as ModelSubsystem[],
  })

  const tester = hub.attach({ id: 'test', kind: 'input' })
  const runnerInput = hub.attach({ id: 'runner', kind: 'input' })
  const runnerReader = hub.attach({ id: 'runner-reader', kind: 'output' })

  let types = stageTypes
  const state = (): PipelineState => ({
    product: runnerReader.read().product as Model,
    workbench: runnerReader.read().store as Model,
    tasks: runnerReader.read()[TASKS_ID],
    stageTypes: types,
  })
  const component = (id: Id): Component => componentOf(state().workbench, id) as Component

  const failing = new Set<Id>()
  const holding = new Set<Id>()

  const send = (type: string, payload: unknown) => {
    void runnerInput.submit({ type, payload }).then((outcome) => {
      if (!outcome.ok) {
        throw new Error(`The fake runner: ${type}: ${outcome.problems.map(({ message }) => message).join(' ')}`)
      }
    })
  }

  const answer = (id: Id) => {
    const target = component(id)
    const entry = (runnerReader.read()[TASKS_ID] as Tasks)[id]
    if (failing.has(target.type)) {
      send(TEST_RESULT, { component: id, error: 'No.' })
      return
    }
    const type = types.find(({ componentType }) => componentType === target.type) as StageType
    const { props } = type
    const input = (entry.props.input ?? []) as readonly ImageItem[]
    const size = typeof entry.event.values.size === 'string' ? entry.event.values.size : ''
    let output: readonly ImageItem[] = input
    const writes: Record<string, FieldValue> = {}
    if (target.type === FILE_TYPE) {
      output = typeof entry.props.file === 'string' ? [item(entry.props.file)] : []
    } else if (target.type === RESULT_TYPE) {
      const source = input.at(0)?.image ?? picture('magenta')
      const result = size === '' ? source : picture(`${source} at ${size}`)
      output = [item(result)]
      writes.pushed = result
      writes.sized = size
    }
    Object.assign(writes, { output, made: propsMark(entry.props, type) })
    send('store/write-fields', {
      writes: Object.entries(writes).map(([name, value]) => ({
        type: 'set-field',
        payload: { component: id, field: props[name], value },
      })),
    })
    if (target.type === RESULT_TYPE) {
      const bytes = output[0].image
      send('product/set-field', { component: shipTarget(target), field: BYTES_FIELD, value: bytes })
    }
    send(TEST_RESULT, { component: id })
  }

  const shipTarget = (result: Component): Id => result.fields[RESULT_FIELDS.target] as Id

  runnerReader.subscribe((event) => {
    if (event.type === 'applied' && event.input.type === SEND_INPUT) {
      const id = (event.input.payload as { component: Id }).component
      if (!holding.has(component(id).type)) {
        answer(id)
      }
    }
  })

  const logs: string[] = []
  const copies: string[] = []
  const copyFailure: { message?: string } = {}
  let ids = 100
  let attached: ReturnType<typeof attachPipelines> | undefined

  // A rule with no end fails the test, and does not hang the run.
  const limited = (port: Port): Pick<Port, 'submit'> => {
    let count = 0
    return {
      submit: (input) =>
        (count += 1) > SEND_LIMIT ?
          Promise.resolve({ ok: false, reason: 'not-permitted', problems: [{ message: 'Too many inputs.' }] })
        : port.submit(input),
    }
  }

  const attach = () => {
    const number = (ids += 1)
    attached = attachPipelines({
      reader: hub.attach({ id: `reconciler-reader-${number}`, kind: 'output' }),
      input: limited(hub.attach({ id: 'reconciler', kind: 'input' })),
      stageTypes: () => types,
      copyBytes: (hash) => {
        if (copyFailure.message !== undefined) {
          return Promise.reject(new Error(copyFailure.message))
        }
        copies.push(hash)
        return Promise.resolve()
      },
      newId: (kind) => {
        ids += 1
        const prefix = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const
        return uid(prefix[kind], ids)
      },
      log: (line) => logs.push(line),
    })
    return attached
  }

  const idle = () => (attached as ReturnType<typeof attachPipelines>).idle()

  return {
    hub,
    state,
    component,
    attach,
    idle,
    logs,
    copies,
    copyFailure,
    /**
     * Each run of a stage of the type fails.
     */
    fail: (type: Id) => failing.add(type),
    succeed: (type: Id) => failing.delete(type),
    /**
     * A run of a stage of the type keeps working.
     */
    hold: (type: Id) => holding.add(type),
    /**
     * Changes the code hash of a stage type, as a write of its script does.
     */
    recode: (componentType: Id) => {
      types = types.map((type) => (type.componentType === componentType ? { ...type, code: 'fnv1a64-new' } : type))
    },
    /**
     * Sends the input, and waits for the reconciler.
     */
    submit: async (input: Input) => {
      const outcome = await tester.submit(input)
      if (!outcome.ok) {
        throw new Error(outcome.problems.map(({ message }) => message).join(' ') || outcome.reason)
      }
      await attached?.idle()
      return outcome.seq
    },
    /**
     * Sends inputs with no wait between them.
     */
    submitAll: async (inputs: readonly Input[]) => {
      const sent = inputs.map((input) => tester.submit(input))
      await Promise.all(sent)
      await attached?.idle()
    },
    /**
     * The inputs of the reconciler after the sequence number.
     */
    sent: (after = 0) =>
      hub
        .record()
        .filter((input) => input.source === 'reconciler' && input.seq > after)
        .map(({ type, payload }) => ({ type, payload: payload as Record<string, unknown> })),
    /**
     * The runs of the reconciler after the sequence number.
     */
    runs: (after = 0) =>
      hub
        .record()
        .filter((input) => input.source === 'reconciler' && input.type === SEND_INPUT && input.seq > after)
        .map((input) => input.payload as { component: Id; name: string; values?: Record<string, unknown> }),
    view: (asset: Id = shipIds.asset) => readPipeline(state(), asset),
    /**
     * The picture of the asset.
     */
    bytes: (asset: Id = shipIds.asset) =>
      state().product.assets.find(({ id }) => id === asset)?.components[0].fields[BYTES_FIELD],
    value: (id: Id, name: string) => {
      const target = component(id)
      return target.fields[fieldOf(target.type, name)]
    },
    fileField: FILE_FIELDS.file,
  }
}
