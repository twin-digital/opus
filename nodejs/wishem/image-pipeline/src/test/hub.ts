import {
  createAssetFilesPart,
  createStore,
  newPropMap,
  PRODUCT_ASSET_FILES_ID,
  TASKS_ID,
  TASKS_STOP,
  type AssetFilesPart,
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
import {
  ASSET_TYPE,
  FILE_FIELDS,
  FILE_TYPE,
  GENERATE_TYPE as GENERATE_STAGE_TYPE,
  JUDGE_TYPE,
  SET_JUDGE_TYPE,
  PIPELINE_FIELDS,
  PIPELINE_TYPE,
} from '../ids.js'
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
/**
 * A stage type that costs no money, with the reference setting `overlay`.
 */
export const OVERLAY_TYPE = uid('ct', 5)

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

const stageDefinition = (
  id: Id,
  label: string,
  first: number,
  setting: { name: string; type: FieldType } = { name: 'axis', type: 'string' },
): ComponentTypeDefinition => ({
  id,
  label,
  fields: [...STANDARD_FIELDS, setting].map(({ name, type }, index) => ({
    id: uid('fld', first + index),
    label: name,
    type,
  })),
})

export const workbenchDefinitions: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  stageDefinition(FLIP_TYPE, 'Flip', 100),
  stageDefinition(GENERATE_TYPE, 'Generate', 200),
  stageDefinition(PICK_TYPE, 'Pick', 300),
  stageDefinition(OVERLAY_TYPE, 'Overlay', 400, { name: 'overlay', type: 'image-list' }),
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
    offered: true,
  }
}

/**
 * `Generate` and `Pick` cost money.
 */
export const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, {}),
  stageType(PIPELINE_TYPE, { state: ['pushed', 'hold'] }),
  stageType(FLIP_TYPE, { each: true }),
  stageType(GENERATE_TYPE, { cost: 0.02 }, true),
  stageType(PICK_TYPE, {}, true),
  stageType(OVERLAY_TYPE, { references: ['overlay'] }),
  stageType(GENERATE_STAGE_TYPE, { action: 'Generate', references: ['references'] }, true),
  stageType(ASSET_TYPE, { references: ['asset'] }),
  stageType(SET_JUDGE_TYPE, { action: 'Judge', references: ['set'] }),
  stageType(JUDGE_TYPE, { each: true, action: 'Judge' }, true),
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

export const pipelineComponent = (values: Readonly<Record<string, FieldValue>> = {}): Component =>
  stageComponent(PIPELINE_TYPE, shipIds.result, { name: 'Result', target: shipIds.target, ...values })

/**
 * The components of a current pipeline of `ship` with the stage `File`, for the picture `name`.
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
    made(pipelineComponent({ stages: [shipIds.first], input: items, output: items, run: 1, pushed: picture(name) })),
  ]
}

/**
 * The IDs of a second pipeline, of the asset `hero`.
 */
export const heroIds = {
  asset: uid('a', 2),
  target: uid('c', 11),
  entity: uid('e', 2),
  first: uid('c', 12),
  second: uid('c', 13),
  result: uid('c', 19),
}

export interface Ship {
  readonly stages: Component[]
  readonly bytes?: string
  readonly width?: number
  readonly height?: number
  /**
   * The pipeline of `hero`, before that of `ship`.
   */
  readonly hero?: { readonly stages: Component[]; readonly bytes?: string }
}

const shipModels = ({ stages, hero, ...values }: Ship) => ({
  product: {
    definitions: [imageDefinition],
    entities: [],
    assets: [
      ...(hero === undefined ? [] : [imageAsset(heroIds.asset, heroIds.target, { bytes: hero.bytes })]),
      imageAsset(shipIds.asset, shipIds.target, values),
    ],
  } satisfies Model,
  workbench: {
    definitions: [...workbenchDefinitions],
    entities: [
      ...(hero === undefined ? [] : [{ id: heroIds.entity, enabled: true, components: hero.stages }]),
      { id: shipIds.entity, enabled: true, components: stages },
    ],
    assets: [],
  } satisfies Model,
})

export const emptyModels = () => ({
  product: { definitions: [imageDefinition], entities: [], assets: [] } as Model,
  workbench: { definitions: [...workbenchDefinitions], entities: [], assets: [] } as Model,
})

const TEST_RESULT = 'test/result'
const UPDATE_ID = 'update'
const UPDATE_RELOAD = 'update/reload'
const UPDATE_RELOAD_FAILED = 'update/reload-failed'
const TASKS_INTERRUPT = 'tasks/interrupt'
const SEND_LIMIT = 100

interface Entry {
  readonly status: 'idle' | 'working' | 'failed' | 'interrupted'
  /**
   * The sequence number of the input of the run.
   */
  readonly seq: number
  readonly error: string | null
  readonly event: { readonly type: string; readonly values: Readonly<Record<string, PropValue>> }
  readonly props: Readonly<Record<string, PropValue>>
  /**
   * The digest of the script set at the send.
   */
  readonly digest: string
}

type Tasks = Readonly<Record<Id, Entry>>

const componentOf = (model: Model, id: Id): Component | undefined =>
  model.entities.flatMap((entity) => entity.components).find((component) => component.id === id)

const refuse = (message: string) => new InputRefusedError([{ message }])

interface Update {
  readonly digest: string
}

/**
 * The part `update` of the fake hub: the digest of the loaded script set. A failed load keeps it.
 */
const fakeUpdate: ModelSubsystem<Update> = {
  id: UPDATE_ID,
  inputs: [UPDATE_RELOAD, UPDATE_RELOAD_FAILED],
  initial: { digest: 'd1' },
  apply: (part, input) => (input.type === UPDATE_RELOAD ? (input.payload as Update) : part),
}

/**
 * The part `tasks` of the fake task runner. It keeps the props, the values, and the sequence number of a run as the real
 * part does. With `isPerson`, it refuses a run of a stage with a secret as the money gate of the update subsystem does.
 */
const createFakeTasks = (
  types: readonly StageType[],
  refused: ReadonlySet<Id>,
  isPerson: ((source: string) => boolean) | undefined,
): ModelSubsystem<Tasks> => ({
  id: TASKS_ID,
  inputs: [SEND_INPUT, TEST_RESULT, TASKS_STOP, TASKS_INTERRUPT],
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
      const owner = (context.read().store as Model).entities.find(({ components }) => components.includes(component))
      if (owner?.enabled === false) {
        throw refuse(`The component ${id} is disabled.`)
      }
      const type = types.find(({ componentType }) => componentType === component.type) as StageType
      if (type.cost && isPerson?.(input.source) === false) {
        throw refuse(`The script ${type.label} uses a secret. Only an action of a person starts its task.`)
      }
      if (held?.status === 'working') {
        throw refuse(`The task of the component ${id} is working.`)
      }
      const props = Object.fromEntries(
        Object.entries(type.props).flatMap(([name, field]) =>
          Object.hasOwn(component.fields, field) ? [[name, component.fields[field] as PropValue]] : [],
        ),
      )
      const event = { type: payload.name as string, values: payload.values ?? {} }
      const { digest } = context.read()[UPDATE_ID] as Update
      return { ...part, [id]: { status: 'working', seq: input.seq, error: null, event, props, digest } }
    }
    if (held?.status !== 'working') {
      throw refuse(`The component ${id} has no working task.`)
    }
    if (input.type === TASKS_INTERRUPT) {
      return { ...part, [id]: { ...held, status: 'interrupted', error: 'The task was interrupted.' } }
    }
    const error = input.type === TASKS_STOP ? 'The task was stopped.' : (payload.error ?? null)
    return { ...part, [id]: { ...held, status: error === null ? 'idle' : 'failed', error } }
  },
})

/**
 * The handler of a run of the fake runner: it gets the mark of the task, and gives the result.
 */
export type Execute = (task: {
  component: Id
  props: Record<string, PropValue>
  values: Record<string, PropValue>
}) => Promise<Record<string, unknown>>

export interface TestHubOptions {
  /**
   * The component types whose runs call a handler, in place of the fixed answer.
   */
  readonly execute?: Readonly<Record<Id, Execute>>
  readonly ship?: Ship
  /**
   * The component types that the hub refuses to run.
   */
  readonly refused?: readonly Id[]
  /**
   * The option of the money gate. With no option, the hub has no gate.
   */
  readonly isPerson?: (source: string) => boolean
  /**
   * Stage types that replace those of the same component type.
   */
  readonly replaced?: readonly StageType[]
  /**
   * False: the hub has no part with the asset files of the product.
   */
  readonly assetFiles?: boolean
}

/**
 * A real hub with the stores `store` and `product`, the asset files of the product, and a fake task runner that answers
 * each `run` with a result. `attach` adds the reconciler with a fake `copyBytes`.
 */
export const createTestHub = ({
  ship,
  refused = [],
  isPerson,
  replaced = [],
  assetFiles = true,
  execute = {},
}: TestHubOptions = {}) => {
  const ownTypes = stageTypes.map(
    (type) => replaced.find(({ componentType }) => componentType === type.componentType) ?? type,
  )
  const refusedTypes = new Set(refused)
  const models = ship === undefined ? emptyModels() : shipModels(ship)
  const hub = createHub({
    subsystems: [
      createStore({ model: models.workbench }),
      createStore({ id: 'product', model: models.product }),
      ...(assetFiles ?
        [
          createAssetFilesPart({
            id: PRODUCT_ASSET_FILES_ID,
            paths: { [shipIds.asset]: ['assets/ship.png'], [heroIds.asset]: ['assets/hero.png'] },
          }),
        ]
      : []),
      fakeUpdate,
      createFakeTasks(ownTypes, refusedTypes, isPerson),
    ] as ModelSubsystem[],
  })

  const tester = hub.attach({ id: 'test', kind: 'input' })
  const runnerInput = hub.attach({ id: 'runner', kind: 'input' })
  const runnerReader = hub.attach({ id: 'runner-reader', kind: 'output' })

  let types: readonly StageType[] = ownTypes
  const state = (): PipelineState => ({
    product: runnerReader.read().product as Model,
    workbench: runnerReader.read().store as Model,
    tasks: runnerReader.read()[TASKS_ID],
    digest: (runnerReader.read()[UPDATE_ID] as Update).digest,
    files: (runnerReader.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined) ?? {},
    stageTypes: types,
  })
  const component = (id: Id): Component => componentOf(state().workbench, id) as Component

  const failing = new Set<Id>()
  const holding = new Set<Id>()
  /**
   * The code of the fake runner: the types at the start, or at the last `update/reload`.
   */
  let loaded: readonly StageType[] = ownTypes
  let loads = 1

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
    const type = loaded.find(({ componentType }) => componentType === target.type) as StageType
    const { props } = type
    const input = (entry.props.input ?? []) as readonly ImageItem[]
    started.push({ component: id, input })
    let output: readonly ImageItem[] = input
    const writes: Record<string, FieldValue> = {}
    let asset: { bytes: string; width?: number; height?: number } | undefined
    if (target.type === FILE_TYPE) {
      output = typeof entry.props.file === 'string' ? [item(entry.props.file)] : []
    } else if (target.type === ASSET_TYPE) {
      const followed = (entry.props.asset ?? []) as readonly ImageItem[]
      output = followed.slice(0, 1).map(({ image }) => item(image))
    } else if (target.type === GENERATE_TYPE) {
      output = [item(picture('generated'))]
      writes.runs = output
    } else if (target.type === PIPELINE_TYPE) {
      const { width, height, blank, pick } = entry.props
      const chosen = input.find(({ image }) => image === pick) ?? input.at(0)
      const source = chosen?.image ?? picture(typeof blank === 'string' ? `blank ${blank}` : 'magenta')
      const size = typeof width === 'number' && typeof height === 'number' ? { width, height } : undefined
      const bytes = size === undefined ? source : picture(`${source} at ${size.width}x${size.height}`)
      output = [item(bytes)]
      writes.pushed = bytes
      asset = { bytes, ...size }
    }
    Object.assign(writes, { output, made: propsMark(entry.props, type) })
    send('store/write-fields', {
      writes: Object.entries(writes).map(([name, value]) => ({
        type: 'set-field',
        payload: { component: id, field: props[name], value },
      })),
    })
    if (asset !== undefined) {
      const component = target.fields[PIPELINE_FIELDS.target] as Id
      const written = [
        [BYTES_FIELD, asset.bytes],
        [WIDTH_FIELD, asset.width],
        [HEIGHT_FIELD, asset.height],
      ] as const
      send('product/write-fields', {
        writes: written.map(([field, value]) =>
          value === undefined ?
            { type: 'clear-field', payload: { component, field } }
          : { type: 'set-field', payload: { component, field, value } },
        ),
      })
    }
    send(TEST_RESULT, { component: id })
  }

  const executions: Promise<void>[] = []
  const started: { component: Id; input: readonly ImageItem[] }[] = []

  const answerWith = async (id: Id, handler: Execute) => {
    const type = loaded.find(({ componentType }) => componentType === component(id).type) as StageType
    const entry = (runnerReader.read()[TASKS_ID] as Tasks)[id]
    let result: Record<string, unknown>
    try {
      result = await handler({ component: id, props: { ...entry.props }, values: { ...entry.event.values } })
    } catch (error) {
      send(TEST_RESULT, { component: id, error: (error as Error).message })
      return
    }
    const held = (runnerReader.read()[TASKS_ID] as Tasks)[id]
    // A run that was interrupted gives no result.
    if (held.status !== 'working' || held.seq !== entry.seq) {
      return
    }
    send('store/write-fields', {
      writes: Object.entries(result).map(([name, value]) =>
        value === undefined ?
          { type: 'clear-field', payload: { component: id, field: type.props[name] } }
        : { type: 'set-field', payload: { component: id, field: type.props[name], value } },
      ),
    })
    send(TEST_RESULT, { component: id })
  }

  runnerReader.subscribe((event) => {
    if (event.type === 'applied' && event.input.type === UPDATE_RELOAD) {
      loaded = types
    }
    if (event.type === 'applied' && event.input.type === SEND_INPUT) {
      const id = (event.input.payload as { component: Id }).component
      const { type } = component(id)
      if (Object.hasOwn(execute, type)) {
        executions.push(answerWith(id, execute[type]))
      } else if (!holding.has(type)) {
        answer(id)
      }
    }
  })

  const logs: string[] = []
  const copies: string[] = []
  const copyFailure: { message?: string } = {}
  let ids = 100
  let attached: ReturnType<typeof attachPipelines> | undefined

  let pause: { matches: (input: Input) => boolean; reached: () => void; released: Promise<undefined> } | undefined

  // A rule with no end fails the test, and does not hang the run.
  const limited = (port: Port): Pick<Port, 'submit'> => {
    let count = 0
    return {
      submit: async (input) => {
        if ((count += 1) > SEND_LIMIT) {
          return { ok: false, reason: 'not-permitted', problems: [{ message: 'Too many inputs.' }] }
        }
        const outcome = await port.submit(input)
        const held = pause
        if (held?.matches(input)) {
          pause = undefined
          held.reached()
          await held.released
        }
        return outcome
      },
    }
  }

  let ports: readonly Port[] = []
  const attach = () => {
    const number = (ids += 1)
    const reader = hub.attach({ id: `reconciler-reader-${number}`, kind: 'output' })
    const input = hub.attach({ id: 'reconciler', kind: 'input' })
    ports = [reader, input]
    attached = attachPipelines({
      reader,
      input: limited(input),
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

  /**
   * Waits for each handler of `execute`, also one that a result of another one starts.
   */
  const settled = async () => {
    let count = -1
    while (count !== executions.length) {
      count = executions.length
      await Promise.all(executions)
      await idle()
    }
  }

  /**
   * Stops the reconciler, and attaches a new one with an empty memory, as a restart of the workbench does.
   */
  const restart = async () => {
    attached?.close()
    await idle()
    ports.forEach((port) => {
      port.close()
    })
    attach()
    await idle()
  }

  /**
   * Sends the input, and waits for the reconciler.
   */
  const submit = async (input: Input) => {
    const outcome = await tester.submit(input)
    if (!outcome.ok) {
      throw new Error(outcome.problems.map(({ message }) => message).join(' ') || outcome.reason)
    }
    await attached?.idle()
    return outcome.seq
  }

  return {
    hub,
    state,
    component,
    attach,
    idle,
    restart,
    settled,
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
     * Changes the code hash of a stage type for the reader, as a write of its script does. The runner keeps its code.
     */
    /**
     * The stage type is gone for the reader, as after the removal of its script.
     */
    forget: (componentType: Id) => {
      types = types.filter((type) => type.componentType !== componentType)
    },
    recode: (componentType: Id) => {
      types = types.map((type) => (type.componentType === componentType ? { ...type, code: 'fnv1a64-new' } : type))
    },
    /**
     * The hub refuses each later run of a stage of the type, as for a script that lost its handler `run`.
     */
    refuse: (type: Id) => refusedTypes.add(type),
    /**
     * Loads the code that the stage types have now into the runner, with a new digest.
     */
    reload: () => submit({ type: UPDATE_RELOAD, payload: { digest: `d${(loads += 1)}` } }),
    /**
     * A load that fails: the runner and the digest stay.
     */
    failReload: () => submit({ type: UPDATE_RELOAD_FAILED, payload: { message: 'No load.' } }),
    /**
     * Sends an input with the source `reconciler`, and gives its outcome.
     */
    submitAsReconciler: (input: Input) => ports[1].submit(input),
    submit,
    /**
     * The runs of the fake runner, each with the input that it got.
     */
    started,
    /**
     * Holds the answer to the next input of the reconciler that matches, after the hub applied it. `reached` settles
     * when the hold starts. `release` ends it.
     */
    pauseAfter: (matches: (input: Input) => boolean) => {
      const released = Promise.withResolvers<undefined>()
      const reached = Promise.withResolvers<undefined>()
      pause = {
        matches,
        reached: () => {
          reached.resolve(undefined)
        },
        released: released.promise,
      }
      return {
        reached: reached.promise,
        release: () => {
          released.resolve(undefined)
        },
      }
    },
    /**
     * Sends inputs with no wait between them, and no wait for the reconciler.
     */
    submitNow: async (inputs: readonly Input[]) => {
      await Promise.all(inputs.map((input) => tester.submit(input)))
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
