import {
  PRODUCT_ASSET_FILES_ID,
  TASKS_ID,
  isEqual,
  taskView,
  type AssetFilesPart,
  type ByteIndexPart,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import {
  actions,
  componentMark,
  GENERATE_TYPE,
  projectCost,
  readPipeline as pipelineView,
  runPlan,
  type NewId,
  type PipelineHost,
  type PipelineState,
  type PipelineView,
  type Plan,
  type RunView,
  type StageType,
  type StageView,
} from '@thrashplay/wishem-image-pipeline'
import { imageOf } from '@thrashplay/wishem-image-pipeline/actions'
import { loadGeneratePrice } from '@thrashplay/wishem-image-pipeline/node'
import type { StagePicture } from '@thrashplay/wishem-scripts'
import { agentInputs } from '../wishes/wish-list.js'
import { NOT_RUNNING, SESSION_CLOSED, problemLine } from './change.js'
import { newId } from './new-id.js'
import { CALL_LIMIT_MS, waitForAnswer } from './packages.js'
import type {
  AddImageAssetArgs,
  AddStageArgs,
  MoveStageArgs,
  ReadPipelineArgs,
  RunStageArgs,
  SelectOutputArgs,
  SetReferencesArgs,
  SetResultArgs,
  SetStageArgs,
  StageArgs,
  StopStageArgs,
} from './schemas.js'
import { NO_PRODUCT } from './target.js'
import type { AskedRun, OpenRun, RunSend, Tool, ToolContext, ToolResult } from './types.js'

/**
 * The time limit of a task with no limit in its entry, in seconds.
 */
const TASK_LIMIT_S = 120
/**
 * The time that `runStage` waits after the time limit of the task, in seconds.
 */
const RUN_MARGIN_S = 30
/**
 * The time that `readPipeline` with `wait` waits with no `timeout`, in seconds.
 */
const READ_LIMIT_S = 60
/**
 * The ID of the part of the update subsystem.
 */
const UPDATE_ID = 'update'

const PREFIXES = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const

const generatePrice = await loadGeneratePrice()

export const newPipelineId: NewId = (kind) => newId(PREFIXES[kind])

export const CLOSED: ToolResult = { ok: false, text: SESSION_CLOSED }

export const stateOf = (context: ToolContext): PipelineState | undefined => {
  const joined = context.port.read()
  const product = joined[context.stores.product] as Model | undefined
  return product === undefined ? undefined : (
      {
        product,
        workbench: joined[context.stores.workbench] as Model,
        tasks: joined[TASKS_ID],
        digest: (joined[UPDATE_ID] as { readonly digest: string } | undefined)?.digest ?? '',
        files: (joined[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined) ?? {},
        stageTypes: context.stageTypes?.() ?? [],
      }
    )
}

const entriesOf = (context: ToolContext, target: 'workbench' | 'product'): Partial<ByteIndexPart> =>
  (context.port.read()[context.byteIndexes[target]] as ByteIndexPart | undefined) ?? {}

/**
 * A picture with the size of the byte index.
 */
const describePicture = (context: ToolContext, picture: StagePicture) => {
  const entry = entriesOf(context, 'workbench')[picture.image] ?? entriesOf(context, 'product')[picture.image]
  const { width, height } = entry ?? {}
  return { ...picture, ...(width === undefined || height === undefined ? {} : { width, height }) }
}

/**
 * The view of a pipeline as the tools give it: the settings by name, and each picture with its size.
 */
const describePipeline = (context: ToolContext, view: PipelineView) => {
  const pictures = (list: readonly StagePicture[]) => list.map((picture) => describePicture(context, picture))
  const described = <T extends RunView>(run: T) => ({
    ...run,
    input: pictures(run.input),
    output: pictures(run.output),
    runs: pictures(run.runs),
  })
  return {
    ...view,
    result: described(view.result),
    stages: view.stages.map((stage) => ({
      ...described(stage),
      settings: Object.fromEntries(stage.settings.map(({ name, value }) => [name, value ?? null])),
      references: stage.references.map(({ setting, items }) => ({ setting, items: pictures(items) })),
    })),
  }
}

const listPipelines = (state: PipelineState): ToolResult => {
  const assets = state.product.assets.flatMap(({ id }) => {
    const image = imageOf(state, id)
    if (image === undefined) {
      return []
    }
    const view = pipelineView(state, id)
    const file = (state.files as Partial<AssetFilesPart>)[id]?.[0]
    const width = image.target.fields[image.fields.width]
    const height = image.target.fields[image.fields.height]
    return [
      {
        asset: id,
        ...(file === undefined ? {} : { file }),
        size: {
          ...(typeof width === 'number' ? { width } : {}),
          ...(typeof height === 'number' ? { height } : {}),
        },
        stages: view?.stages.length ?? 0,
        settled: view?.settled ?? false,
        cost: view?.cost ?? 0,
      },
    ]
  })
  const total = projectCost(state)
  const money = (value: number) => `$${value.toFixed(2)}`
  const lines = assets.map(({ asset, file, size, stages, settled, cost }) => {
    const pixels = 'width' in size && 'height' in size ? `${String(size.width)}x${String(size.height)}` : 'no size'
    return `${asset} ${file ?? 'no file'} ${pixels} stages: ${String(stages)} settled: ${String(settled)} cost: ${money(cost)}`
  })
  const listed = lines.length === 0 ? ['The product has no image asset.'] : lines
  return {
    ok: true,
    value: { assets, total },
    text: [...listed, `Total cost: ${money(total)}`].join('\n'),
  }
}

/**
 * The pipeline of the asset when `done` is true for it, or at the latest after `limitMs`. No value when the wish
 * session closes first.
 */
const waitForPipeline = (
  context: ToolContext,
  asset: Id,
  limitMs: number,
  done: (view: PipelineView | undefined) => boolean,
): Promise<PipelineView | undefined | 'closed'> =>
  new Promise((resolve) => {
    let ended = false
    const read = (): PipelineView | undefined => {
      const state = stateOf(context)
      return state === undefined ? undefined : pipelineView(state, asset)
    }
    const end = (value: PipelineView | undefined | 'closed') => {
      if (!ended) {
        ended = true
        clearTimeout(timer)
        unsubscribe()
        resolve(value)
      }
    }
    const check = () => {
      const view = read()
      if (done(view)) {
        end(view)
      }
    }
    const timer = setTimeout(() => {
      end(read())
    }, limitMs)
    const unsubscribe = context.port.subscribe((event) => {
      if (event.type === 'stopping') {
        end(read())
      } else {
        check()
      }
    })
    void context.whenClosed.then(() => {
      end('closed')
    })
    check()
  })

const readResult = (context: ToolContext, view: PipelineView | undefined): ToolResult =>
  view === undefined ?
    { ok: false, text: 'asset: The asset has no picture.' }
  : { ok: true, value: describePipeline(context, view) }

export const readPipeline: Tool<ReadPipelineArgs> = async (context, args) => {
  const state = stateOf(context)
  if (state === undefined) {
    return { ok: false, text: NO_PRODUCT }
  }
  const { asset, wait, timeout = READ_LIMIT_S } = args
  if (asset === undefined) {
    return listPipelines(state)
  }
  // An image asset with no pipeline yet gets one from the reconciler.
  if (wait !== true || imageOf(state, asset) === undefined) {
    return readResult(context, pipelineView(state, asset))
  }
  const view = await waitForPipeline(context, asset, timeout * 1000, (read) => read?.settled === true)
  return view === 'closed' ? CLOSED : readResult(context, view)
}

/**
 * Makes the workbench byte storage hold the bytes of a hash that the product or the workbench holds.
 */
const copyBytes = async (context: ToolContext, hash: string): Promise<void> => {
  const { workbench, product } = context.bytes
  if (workbench === undefined) {
    throw new Error('The workbench has no byte storage.')
  }
  const data = (await product?.read(hash)) ?? (await workbench.read(hash))
  if (data === undefined) {
    throw new Error(`No byte storage holds the picture ${hash}.`)
  }
  const mediaType = entriesOf(context, 'product')[hash]?.mediaType
  const result = await workbench.put(data, mediaType === undefined ? {} : { mediaType })
  if (!result.ok) {
    throw new Error(result.problems[0]?.message ?? `The byte storage refused the picture: ${result.reason}`)
  }
}

const hostOf = (context: ToolContext): PipelineHost => ({
  submit: async (input) => {
    const result = await context.port.submit(input)
    if (result.ok || (result.reason !== 'not-running' && result.reason !== 'not-permitted')) {
      return result
    }
    return { ...result, problems: [{ message: result.reason === 'not-running' ? NOT_RUNNING : SESSION_CLOSED }] }
  },
  copyBytes: (hash) => copyBytes(context, hash),
  ensure: async (hash) => {
    const { workbench, product } = context.bytes
    const entries = await Promise.all([workbench?.ensure?.(hash), product?.ensure?.(hash)])
    if (entries.every((entry) => entry === undefined)) {
      throw new Error(`No byte storage has bytes for ${hash}.`)
    }
  },
  copyToProduct: async (hash) => {
    const { workbench, product } = context.bytes
    const data = await workbench?.read(hash)
    if (data === undefined || product === undefined) {
      throw new Error(`No byte storage holds the picture ${hash}.`)
    }
    const mediaType = entriesOf(context, 'workbench')[hash]?.mediaType
    const result = await product.put(data, mediaType === undefined ? {} : { mediaType })
    if (!result.ok) {
      throw new Error(result.problems[0]?.message ?? `The byte storage refused the picture: ${result.reason}`)
    }
  },
})

/**
 * The argument that each problem of a plan is about. A problem that no rule matches is about the argument of the tool.
 */
const ARGUMENTS: readonly (readonly [RegExp, string])[] = [
  [/^The asset has no picture\./, 'asset'],
  [/^The pipeline has no stage |^The stage .* works\./, 'stage'],
  [/is not a stage type\./, 'type'],
  [/^The position is not from /, 'position'],
  [/^The pipeline has a stage with the name |^The name |has no field Name\./, 'name'],
  [/ has no setting "/, 'settings'],
  [/ has no picture "/, 'pictures'],
  [/^The color of the blank picture /, 'blank'],
  [/ is not an input of the result\./, 'pick'],
]

/**
 * The argument of a problem of no rule, or a function that gives it for the problem.
 */
export type Fallback = string | ((problem: string) => string)

/**
 * The argument of a problem that a tool knows better than the rules of `ARGUMENTS`, or no value.
 */
type Own = (problem: string) => string | undefined

export const namedProblem = (problem: string, fallback: Fallback, own?: Own): ToolResult => {
  if (problem === NOT_RUNNING || problem === SESSION_CLOSED) {
    return { ok: false, text: problem }
  }
  const argument =
    own?.(problem) ??
    ARGUMENTS.find(([pattern]) => pattern.test(problem))?.[1] ??
    (typeof fallback === 'string' ? fallback : fallback(problem))
  return { ok: false, text: `${argument}: ${problem}` }
}

/**
 * The argument of a problem of `setReferences`, when it is not the argument that the rules of `ARGUMENTS` give. A
 * problem of one reference is the first one that the list up to that reference gives.
 */
const referenceArgument = (state: PipelineState, args: SetReferencesArgs, problem: string): string | undefined => {
  const plan = (references: SetReferencesArgs['references']) =>
    actions.setReferences(state, { ...args, references }, newPipelineId)
  const problemOf = (made: Plan) => (made.ok ? undefined : made.problem)
  if (problemOf(plan([])) === problem) {
    if (!problem.includes(' has no reference setting')) {
      return undefined
    }
    return args.setting === undefined ? 'stage' : 'setting'
  }
  const index = args.references.findIndex((_, at) => problemOf(plan(args.references.slice(0, at + 1))) === problem)
  if (index === -1) {
    return 'references'
  }
  const field = REFERENCE_FIELDS.find(([pattern]) => pattern.test(problem))?.[1]
  return `references.${String(index)}${field === undefined ? '' : `.${field}`}`
}

/**
 * The field of a reference that a problem of one reference is about.
 */
const REFERENCE_FIELDS: readonly (readonly [RegExp, string])[] = [
  [/^The name /, 'name'],
  [/ has no stage "| has a stage and no asset\./, 'stage'],
  [/^No stage of the pipeline has the picture /, 'picture'],
  [/^The setting has no reference | is kept two times\./, 'keep'],
  [/^The reference to |^An asset cannot refer | is not an image asset\.| has no pipeline\./, 'asset'],
]

export type Applied = { ok: true; seq: number; made: Readonly<Record<string, Id>> } | { ok: false; result: ToolResult }

/**
 * Runs the plan of an action with the source of the wish. `fallback` is the argument of a problem of no rule.
 */
export const apply = async (
  context: ToolContext,
  tool: string,
  fallback: Fallback,
  plan: (state: PipelineState) => Plan,
  own?: (state: PipelineState, problem: string) => string | undefined,
): Promise<Applied> => {
  await context.holdBeforeSubmit?.(tool)
  if (!context.isOpen()) {
    return { ok: false, result: CLOSED }
  }
  const state = stateOf(context)
  if (state === undefined) {
    return { ok: false, result: { ok: false, text: NO_PRODUCT } }
  }
  const made = plan(state)
  const outcome = await runPlan(made, hostOf(context))
  return outcome.ok && made.ok ?
      { ok: true, seq: outcome.seq, made: made.made }
    : {
        ok: false,
        result: namedProblem(outcome.ok ? '' : outcome.problem, fallback, (problem) => own?.(state, problem)),
      }
}

const change = async (
  context: ToolContext,
  tool: string,
  fallback: string,
  plan: (state: PipelineState) => Plan,
): Promise<ToolResult> => {
  const applied = await apply(context, tool, fallback, plan)
  return applied.ok ? { ok: true, value: { ok: true, seq: applied.seq, ...applied.made } } : applied.result
}

const SIZE_PROBLEM = 'The size is not from '

const isSide = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= 1024

/**
 * The argument of a problem of the size: the value that is not correct, or else the value that the call gives.
 */
const sizeArgument = ({ width, height }: Pick<SetResultArgs, 'width' | 'height'>): string => {
  if (typeof width === 'number' && !isSide(width)) {
    return 'width'
  }
  if (typeof height === 'number' && !isSide(height)) {
    return 'height'
  }
  return width === undefined ? 'height' : 'width'
}

export const addImageAsset: Tool<AddImageAssetArgs> = async (context, args) => {
  if (args.source === 'empty' && args.file !== undefined) {
    return { ok: false, text: 'file: The argument file is only for the source "file".' }
  }
  const fallback = (problem: string): string =>
    problem.startsWith(SIZE_PROBLEM) ? sizeArgument(args)
    : args.source === 'file' ? 'file'
    : 'source'
  const applied = await apply(context, 'addImageAsset', fallback, (state) =>
    actions.newImageAsset(
      state,
      {
        source: args.source,
        ...(args.file === undefined ? {} : { file: args.file }),
        ...(args.name === undefined ? {} : { name: args.name }),
        ...(args.width === undefined ? {} : { width: args.width }),
        ...(args.height === undefined ? {} : { height: args.height }),
      },
      newPipelineId,
    ),
  )
  return applied.ok ?
      { ok: true, value: { ok: true, seq: applied.seq, asset: applied.made.asset, pipeline: applied.made.entity } }
    : applied.result
}

export const addStage: Tool<AddStageArgs> = (context, args) =>
  change(context, 'addStage', 'type', (state) => {
    // By ID, the action refuses a type that is not offered.
    const type =
      state.stageTypes.find(({ componentType }) => componentType === args.type) ??
      state.stageTypes.find(({ label, offered }) => offered && label === args.type)
    return actions.addStage(
      state,
      {
        asset: args.asset,
        type: type?.componentType ?? args.type,
        ...(args.position === undefined ? {} : { position: args.position }),
      },
      newPipelineId,
    )
  })

export const removeStage: Tool<StageArgs> = (context, args) =>
  change(context, 'removeStage', 'stage', (state) => actions.removeStage(state, args, newPipelineId))

export const moveStage: Tool<MoveStageArgs> = (context, args) =>
  change(context, 'moveStage', 'position', (state) => actions.moveStage(state, args, newPipelineId))

export const setStage: Tool<SetStageArgs> = (context, args) => {
  const { asset, stage, enabled, name, settings } = args
  const fallback =
    settings !== undefined ? 'settings'
    : name !== undefined ? 'name'
    : 'enabled'
  return change(context, 'setStage', fallback, (state) =>
    actions.setStage(
      state,
      {
        asset,
        stage,
        ...(enabled === undefined ? {} : { enabled }),
        ...(name === undefined ? {} : { name }),
        ...(settings === undefined ? {} : { settings }),
      },
      newPipelineId,
    ),
  )
}

export const stopStage: Tool<StopStageArgs> = (context, { asset, stage }) =>
  change(context, 'stopStage', 'stage', (state) =>
    actions.stopStage(state, { asset, ...(stage === undefined ? {} : { stage }) }),
  )

export const setReferences: Tool<SetReferencesArgs> = async (context, args) => {
  const applied = await apply(
    context,
    'setReferences',
    'references',
    (state) => actions.setReferences(state, args, newPipelineId),
    (state, problem) => referenceArgument(state, args, problem),
  )
  return applied.ok ? { ok: true, value: { ok: true, seq: applied.seq } } : applied.result
}

export const selectOutput: Tool<SelectOutputArgs> = (context, args) =>
  change(context, 'selectOutput', 'pictures', (state) => actions.selectOutput(state, args, newPipelineId))

export const keepOutput: Tool<StageArgs> = (context, args) =>
  change(context, 'keepOutput', 'stage', (state) => actions.keepOutput(state, args))

export const setResult: Tool<SetResultArgs> = (context, args) => {
  const { asset, width, height, blank, pick } = args
  return change(context, 'setResult', sizeArgument(args), (state) => {
    const input = pipelineView(state, asset)?.result.input ?? []
    const picture = input.find(({ label }) => label !== undefined && label === pick)?.image ?? pick
    return actions.setResult(state, {
      asset,
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      ...(blank === undefined ? {} : { blank }),
      ...(picture === undefined ? {} : { pick: picture }),
    })
  })
}

const NOT_APPROVED: ToolResult = { ok: false, text: 'The designer did not approve the run.' }

const RUN_CHANGED: ToolResult = {
  ok: false,
  text: 'The run changed after the question to the designer. Call runStage again to ask again.',
}

const pendingRun = (seq: number): ToolResult => ({
  ok: true,
  value: { ok: false, pending: true, stage: 'waiting', seq },
  text: 'The designer has not answered yet. Call runStage again with the same input to keep waiting.',
})

/**
 * The price of the question: the estimate of `Generate` in whole cents, at least one, or else `cost` of the sidecar.
 */
const priceOf = (stage: StageView, values: RunStageArgs['values']): AskedRun['price'] => {
  if (stage.type !== GENERATE_TYPE) {
    return stage.price ?? null
  }
  const settings = Object.fromEntries(stage.settings.map(({ name, value }) => [name, value]))
  const estimate = generatePrice(settings, typeof values?.refine === 'string')
  return estimate === undefined ? 'unknown' : Math.max(1, Math.round(estimate * 100)) / 100
}

/**
 * The component that a call of `runStage` runs. `paid` is set when its stage type costs money.
 */
interface RunTarget {
  component: Id
  paid?: { stage: string; file: string; price: AskedRun['price'] }
}

const planRun = (state: PipelineState, { asset, stage, values }: RunStageArgs): Plan =>
  actions.runStage(
    state,
    { asset, ...(stage === undefined ? {} : { stage }), ...(values === undefined ? {} : { values }) },
    newPipelineId,
  )

const fallbackOf = ({ values }: RunStageArgs): string => (values === undefined ? 'stage' : 'values')

const targetIn = (state: PipelineState, args: RunStageArgs): RunTarget | ToolResult => {
  const plan = planRun(state, args)
  if (!plan.ok) {
    return namedProblem(plan.problem, fallbackOf(args))
  }
  const { component } = plan.inputs[0].payload as { component: Id }
  const stage = pipelineView(state, args.asset)?.stages.find((item) => item.component === component)
  if (stage?.cost !== true) {
    return { component }
  }
  const file = (state.files as Partial<AssetFilesPart>)[args.asset]?.[0] ?? args.asset
  return { component, paid: { stage: stage.name, file, price: priceOf(stage, args.values) } }
}

const targetOf = (context: ToolContext, args: RunStageArgs): RunTarget | ToolResult => {
  const state = stateOf(context)
  return state === undefined ? { ok: false, text: NO_PRODUCT } : targetIn(state, args)
}

/**
 * The run that a call asks for in the current state. A run that costs no money is not a run of a question.
 */
const runIn = (state: PipelineState, args: RunStageArgs): AskedRun | ToolResult => {
  const target = targetIn(state, args)
  if (!('component' in target)) {
    return target
  }
  const { component, paid } = target
  if (paid === undefined) {
    return RUN_CHANGED
  }
  // A paid target has a component of a stage and its stage type.
  const held = state.workbench.entities.flatMap(({ components }) => components).find(({ id }) => id === component)
  const type = state.stageTypes.find(({ componentType }) => componentType === held?.type) as StageType
  const mark = componentMark(held as NonNullable<typeof held>, type)
  return { component, ...paid, mark, ...(args.values === undefined ? {} : { values: args.values }) }
}

const NO_SCRIPT = ' has no script.'

const digestOf = (context: ToolContext): unknown =>
  (context.port.read()[UPDATE_ID] as { digest?: unknown } | undefined)?.digest

const runOf = (context: ToolContext, args: RunStageArgs): AskedRun | ToolResult => {
  const state = stateOf(context)
  return state === undefined ? { ok: false, text: NO_PRODUCT } : runIn(state, args)
}

/**
 * Waits until the set of scripts that is loaded changes, the wish session closes, or `limitMs` passes.
 */
const waitForScripts = (context: ToolContext, since: unknown, limitMs: number): Promise<'closed' | 'done'> =>
  new Promise((resolve) => {
    const end = (value: 'closed' | 'done') => {
      clearTimeout(timer)
      unsubscribe()
      resolve(value)
    }
    const timer = setTimeout(() => {
      end('done')
    }, limitMs)
    const unsubscribe = context.port.subscribe((event) => {
      if (event.type === 'stopping' || digestOf(context) !== since) {
        end('done')
      }
    })
    void context.whenClosed.then(() => {
      end('closed')
    })
    if (digestOf(context) !== since) {
      end('done')
    }
  })

/**
 * Sends the event `run` to the component. A call with no stage runs the pipeline component. A new script that is not
 * loaded yet refuses the event, so the send waits for the load until `deadline`.
 */
const sendRun = async (
  context: ToolContext,
  args: RunStageArgs,
  component: Id,
  asked?: { run: AskedRun; asset: Id },
  deadline = Date.now() + (context.callLimitMs ?? CALL_LIMIT_MS),
): Promise<RunSend> => {
  const target = args.stage === undefined ? args : { ...args, stage: component }
  for (;;) {
    const since = digestOf(context)
    let changed = false as boolean
    const applied = await apply(context, 'runStage', fallbackOf(args), (state) => {
      // The state is read after the hold, so a change during the hold shows here.
      if (asked !== undefined) {
        const run = runIn(state, args)
        if ('ok' in run || !isAskedRun(run, asked.run, asked.asset)) {
          changed = true
          return { ok: false, problem: RUN_CHANGED.text }
        }
      }
      return planRun(state, target)
    })
    if (changed) {
      return { ok: false, result: RUN_CHANGED }
    }
    if (applied.ok) {
      return { ok: true, seq: applied.seq }
    }
    const left = deadline - Date.now()
    if (applied.result.ok || !applied.result.text.endsWith(NO_SCRIPT) || left <= 0) {
      return applied
    }
    if ((await waitForScripts(context, since, left)) === 'closed') {
      return { ok: false, result: CLOSED }
    }
  }
}

/**
 * The result of a sent run: with `wait`, the pipeline when it is settled or a task of it failed.
 */
const afterRun = async (context: ToolContext, args: RunStageArgs, component: Id, sent: RunSend) => {
  if (!sent.ok) {
    return sent.result
  }
  const { seq } = sent
  if (args.wait === false) {
    return { ok: true, value: { ok: true, seq } } as const
  }
  const entries = context.port.read()[TASKS_ID] as Readonly<Record<Id, { timeLimit?: number }>> | undefined
  const limit = entries?.[component]?.timeLimit ?? TASK_LIMIT_S
  // A task of the pipeline failed since the input of the run.
  const failed = (view: PipelineView) => {
    const tasks = context.port.read()[TASKS_ID]
    return [...view.stages, view.result].some(
      (run) =>
        taskView(tasks, run.component).status === 'failed' &&
        (tasks as Record<Id, { seq: number }>)[run.component].seq >= seq,
    )
  }
  const view = await waitForPipeline(
    context,
    args.asset,
    (limit + RUN_MARGIN_S) * 1000,
    (read) => read === undefined || read.settled || failed(read),
  )
  if (view === 'closed') {
    return CLOSED
  }
  return view === undefined ?
      ({ ok: false, text: 'asset: The asset has no picture.' } as const)
    : ({ ok: true, value: { ok: true, seq, pipeline: describePipeline(context, view) } } as const)
}

/**
 * A question with no file path names the asset by its ID, so a path that appears later is not a change of the run.
 */
const isAskedRun = (run: AskedRun, asked: AskedRun, asset: Id): boolean =>
  isEqual(asked.file === asset ? { ...run, file: asset } : run, asked)

/**
 * Sends the run question, and keeps it in the session.
 */
const askRun = async (
  context: ToolContext,
  args: RunStageArgs & { stage: string },
  run: AskedRun,
): Promise<OpenRun | ToolResult> => {
  await context.holdBeforeSubmit?.('runStage')
  if (!context.isOpen()) {
    return CLOSED
  }
  const { component, stage, file, price } = run
  const asked = await context.port.submit(agentInputs.ask({ wish: context.wish, kind: 'run', stage, file, price }))
  if (!asked.ok) {
    return {
      ok: false,
      text:
        asked.reason === 'not-running' ? NOT_RUNNING
        : asked.reason === 'not-permitted' ? SESSION_CLOSED
        : `The workbench refused the request. ${asked.problems.map(problemLine).join('\n')}`,
    }
  }
  const open: OpenRun = { seq: asked.seq, asset: args.asset, stage: args.stage, component, run }
  context.session.openRun = open
  return open
}

/**
 * Waits for the answer of the designer, and runs the stage after `allow`. One approval gives at most one run, and only
 * the run of its question.
 */
const answerRun = async (
  context: ToolContext,
  args: RunStageArgs,
  open: OpenRun,
  deadline: number,
): Promise<ToolResult> => {
  const ended = await waitForAnswer(context, open.seq, deadline)
  if (ended.kind === 'closed') {
    return CLOSED
  }
  if (ended.kind === 'deadline') {
    return pendingRun(open.seq)
  }
  const forget = () => {
    if (context.session.openRun === open) {
      context.session.openRun = undefined
    }
  }
  if (ended.value !== 'allowed') {
    forget()
    return NOT_APPROVED
  }
  if (open.sending === undefined) {
    const run = runOf(context, args)
    if ('ok' in run || !isAskedRun(run, open.run, args.asset)) {
      // The approval is spent also for each other call that waits for it.
      open.sending = Promise.resolve({ ok: false, result: RUN_CHANGED })
      forget()
      return RUN_CHANGED
    }
    open.sending = sendRun(context, args, open.component, { run: open.run, asset: args.asset })
  } else if (!isEqual(args.values, open.run.values)) {
    // The send works the component, so only the values of this call can show another run.
    return RUN_CHANGED
  }
  const sent = await open.sending
  forget()
  return afterRun(context, args, open.component, sent)
}

export const runStage: Tool<RunStageArgs> = async (context, args) => {
  const deadline = Date.now() + (context.callLimitMs ?? CALL_LIMIT_MS)
  const { asset, stage } = args
  const open = context.session.openRun
  if (open?.asset === asset && open.stage === stage) {
    return answerRun(context, args, open, deadline)
  }
  const target = targetOf(context, args)
  if (!('component' in target)) {
    return target
  }
  const { component, paid } = target
  // The pipeline component costs no money, so a paid run has a stage.
  if (paid === undefined || stage === undefined) {
    return afterRun(context, args, component, await sendRun(context, args, component))
  }
  const run = runOf(context, args)
  if ('ok' in run) {
    return run
  }
  const asked = await askRun(context, { ...args, stage }, run)
  return 'seq' in asked ? answerRun(context, args, asked, deadline) : asked
}
