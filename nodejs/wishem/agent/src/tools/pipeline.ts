import {
  PRODUCT_ASSET_FILES_ID,
  TASKS_ID,
  taskView,
  type AssetFilesPart,
  type ByteIndexPart,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import {
  actions,
  readPipeline as pipelineView,
  runPlan,
  type NewId,
  type PipelineHost,
  type PipelineState,
  type PipelineView,
  type Plan,
} from '@thrashplay/wishem-image-pipeline'
import { imageOf } from '@thrashplay/wishem-image-pipeline/actions'
import type { StagePicture } from '@thrashplay/wishem-scripts'
import { NOT_RUNNING, SESSION_CLOSED } from './change.js'
import { newId } from './new-id.js'
import type {
  AddImageAssetArgs,
  AddStageArgs,
  MoveStageArgs,
  ReadPipelineArgs,
  RunStageArgs,
  SelectOutputArgs,
  SetAssetSizeArgs,
  SetStageArgs,
  StageArgs,
} from './schemas.js'
import { NO_PRODUCT } from './target.js'
import type { Tool, ToolContext, ToolResult } from './types.js'

/**
 * The time limit of a task with no limit in its entry, in seconds.
 */
const TASK_LIMIT_S = 120
/**
 * The time that `runStage` waits after the time limit of the task, in seconds.
 */
const RUN_MARGIN_S = 30

const PREFIXES = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const

const newPipelineId: NewId = (kind) => newId(PREFIXES[kind])

const CLOSED: ToolResult = { ok: false, text: SESSION_CLOSED }

const stateOf = (context: ToolContext): PipelineState | undefined => {
  const joined = context.port.read()
  const product = joined[context.stores.product] as Model | undefined
  return product === undefined ? undefined : (
      {
        product,
        workbench: joined[context.stores.workbench] as Model,
        tasks: joined[TASKS_ID],
        stageTypes: context.stageTypes?.() ?? [],
      }
    )
}

const entriesOf = (context: ToolContext, target: 'workbench' | 'product'): ByteIndexPart =>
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
  return {
    ...view,
    stages: view.stages.map((stage) => ({
      ...stage,
      settings: Object.fromEntries(stage.settings.map(({ name, value }) => [name, value ?? null])),
      input: pictures(stage.input),
      output: pictures(stage.output),
      runs: pictures(stage.runs),
    })),
  }
}

const listPipelines = (context: ToolContext, state: PipelineState): ToolResult => {
  const files = context.port.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined
  const assets = state.product.assets.flatMap(({ id }) => {
    const image = imageOf(state, id)
    if (image === undefined) {
      return []
    }
    const view = pipelineView(state, id)
    const file = files?.[id]?.[0]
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
      },
    ]
  })
  const lines = assets.map(({ asset, file, size, stages, settled }) => {
    const pixels = 'width' in size && 'height' in size ? `${String(size.width)}x${String(size.height)}` : 'no size'
    return `${asset} ${file ?? 'no file'} ${pixels} stages: ${String(stages)} settled: ${String(settled)}`
  })
  return {
    ok: true,
    value: { assets },
    text: lines.length === 0 ? 'The product has no image asset.' : lines.join('\n'),
  }
}

export const readPipeline: Tool<ReadPipelineArgs> = (context, args) => {
  const state = stateOf(context)
  if (state === undefined) {
    return Promise.resolve({ ok: false, text: NO_PRODUCT })
  }
  if (args.asset === undefined) {
    return Promise.resolve(listPipelines(context, state))
  }
  const view = pipelineView(state, args.asset)
  return Promise.resolve(
    view === undefined ?
      { ok: false, text: 'asset: The asset has no picture.' }
    : { ok: true, value: describePipeline(context, view) },
  )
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
})

/**
 * The argument that each problem of a plan is about. A problem that no rule matches is about the argument of the tool.
 */
const ARGUMENTS: readonly (readonly [RegExp, string])[] = [
  [/^The asset has no picture\./, 'asset'],
  [/^The pipeline has no stage |^The result stage cannot be removed\.|^The stage .* works\./, 'stage'],
  [/is not a stage type\.|^The pipeline has one result stage\./, 'type'],
  [/^The result stage is always the last stage\./, 'position'],
  [/^The result stage cannot be turned off\./, 'enabled'],
  [/^The pipeline has a stage with the name |has no field Name\./, 'name'],
  [/ has no setting "/, 'settings'],
  [/ has no picture "/, 'pictures'],
]

const namedProblem = (problem: string, fallback: string): ToolResult => {
  if (problem === NOT_RUNNING || problem === SESSION_CLOSED) {
    return { ok: false, text: problem }
  }
  const argument = ARGUMENTS.find(([pattern]) => pattern.test(problem))?.[1] ?? fallback
  return { ok: false, text: `${argument}: ${problem}` }
}

type Applied = { ok: true; seq: number; made: Readonly<Record<string, Id>> } | { ok: false; result: ToolResult }

/**
 * Runs the plan of an action with the source of the wish. `fallback` is the argument of a problem of no rule.
 */
const apply = async (
  context: ToolContext,
  tool: string,
  fallback: string,
  plan: (state: PipelineState) => Plan,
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
    : { ok: false, result: namedProblem(outcome.ok ? '' : outcome.problem, fallback) }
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

export const addImageAsset: Tool<AddImageAssetArgs> = async (context, args) => {
  if (args.source === 'empty' && args.file !== undefined) {
    return { ok: false, text: 'file: The argument file is only for the source "file".' }
  }
  const applied = await apply(context, 'addImageAsset', args.source === 'file' ? 'file' : 'source', (state) =>
    actions.newImageAsset(
      state,
      {
        source: args.source,
        ...(args.file === undefined ? {} : { file: args.file }),
        ...(args.name === undefined ? {} : { name: args.name }),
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
    const type =
      state.stageTypes.find(({ componentType }) => componentType === args.type) ??
      state.stageTypes.find(({ label }) => label === args.type)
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

export const stopStage: Tool<StageArgs> = (context, args) =>
  change(context, 'stopStage', 'stage', (state) => actions.stopStage(state, args))

export const selectOutput: Tool<SelectOutputArgs> = (context, args) =>
  change(context, 'selectOutput', 'pictures', (state) => actions.selectOutput(state, args, newPipelineId))

const isSide = (value: number | undefined): boolean =>
  value !== undefined && Number.isInteger(value) && value >= 1 && value <= 1024

export const setAssetSize: Tool<SetAssetSizeArgs> = (context, args) =>
  change(context, 'setAssetSize', isSide(args.width) ? 'height' : 'width', (state) =>
    actions.setAssetSize(state, {
      asset: args.asset,
      ...(args.width === undefined ? {} : { width: args.width }),
      ...(args.height === undefined ? {} : { height: args.height }),
    }),
  )

/**
 * The pipeline after the run that the input `seq` started: when it is settled, when a task of it failed since that
 * input, or at the latest after `limitMs`. No value when the wish session closes first.
 */
const afterRun = (
  context: ToolContext,
  asset: Id,
  seq: number,
  limitMs: number,
): Promise<PipelineView | undefined | 'closed'> =>
  new Promise((resolve) => {
    let done = false
    let unsubscribe: (() => void) | undefined
    const read = (): PipelineView | undefined => {
      const state = stateOf(context)
      return state === undefined ? undefined : pipelineView(state, asset)
    }
    const end = (value: PipelineView | undefined | 'closed') => {
      if (!done) {
        done = true
        clearTimeout(timer)
        unsubscribe?.()
        resolve(value)
      }
    }
    const check = () => {
      const view = read()
      const tasks = context.port.read()[TASKS_ID]
      const failed = view?.stages.some(
        ({ component }) =>
          taskView(tasks, component).status === 'failed' &&
          (tasks as Record<Id, { seq: number }>)[component].seq >= seq,
      )
      if (view === undefined || view.settled || failed === true) {
        end(view)
      }
    }
    const timer = setTimeout(() => {
      end(read())
    }, limitMs)
    unsubscribe = context.port.subscribe((event) => {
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

export const runStage: Tool<RunStageArgs> = async (context, args) => {
  const { asset, stage, values } = args
  let component: Id | undefined
  const applied = await apply(context, 'runStage', values === undefined ? 'stage' : 'values', (state) => {
    const plan = actions.runStage(state, { asset, stage, ...(values === undefined ? {} : { values }) }, newPipelineId)
    component = plan.ok ? (plan.inputs[0].payload as { component: Id }).component : undefined
    return plan
  })
  if (!applied.ok) {
    return applied.result
  }
  if (args.wait === false) {
    return { ok: true, value: { ok: true, seq: applied.seq } }
  }
  const entries = context.port.read()[TASKS_ID] as Readonly<Record<Id, { timeLimit?: number }>> | undefined
  const limit = entries?.[component as Id]?.timeLimit ?? TASK_LIMIT_S
  const view = await afterRun(context, asset, applied.seq, (limit + RUN_MARGIN_S) * 1000)
  if (view === 'closed') {
    return CLOSED
  }
  return view === undefined ?
      { ok: false, text: 'asset: The asset has no picture.' }
    : { ok: true, value: { ok: true, seq: applied.seq, pipeline: describePipeline(context, view) } }
}
