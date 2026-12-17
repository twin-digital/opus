import type { Id } from '@thrashplay/wishem-core'
import {
  actions,
  garbagePlan,
  readPipeline as pipelineView,
  type GarbagePlan,
  type PipelineState,
} from '@thrashplay/wishem-image-pipeline'
import { apply, CLOSED, newPipelineId, stateOf } from './pipeline.js'
import type {
  CollectGarbageArgs,
  ListPipelineStatesArgs,
  PromotePictureArgs,
  RemovePicturesArgs,
  RestorePipelineStateArgs,
} from './schemas.js'
import { NO_PRODUCT } from './target.js'
import type { Tool, ToolContext, ToolResult } from './types.js'

const NO_HISTORY: ToolResult = { ok: false, text: 'The workbench keeps no history of the states.' }
const NO_ASSET: ToolResult = { ok: false, text: 'asset: The asset has no picture.' }
const NO_STATE = 'state: This key is not a state of the asset. Call listPipelineStates.'

const NO_HASHES: ReadonlySet<string> = new Set()

const keptOf = (context: ToolContext, asset: Id): ReadonlySet<string> => context.history?.hashes(asset) ?? NO_HASHES

/**
 * The state of the product, or the result that says why there is none.
 */
const readable = (context: ToolContext, asset?: Id): PipelineState | ToolResult => {
  if (!context.isOpen()) {
    return CLOSED
  }
  const state = stateOf(context)
  if (state === undefined) {
    return { ok: false, text: NO_PRODUCT }
  }
  return asset !== undefined && pipelineView(state, asset) === undefined ? NO_ASSET : state
}

const isResult = (value: PipelineState | ToolResult): value is ToolResult => 'ok' in value

export const listPipelineStates: Tool<ListPipelineStatesArgs> = async (context, { asset }) => {
  if (context.history === undefined) {
    return NO_HISTORY
  }
  const read = readable(context, asset)
  if (isResult(read)) {
    return read
  }
  return { ok: true, value: { asset, states: await context.history.listStates(asset) } }
}

export const restorePipelineState: Tool<RestorePipelineStateArgs> = async (context, { asset, state: key }) => {
  if (context.history === undefined) {
    return NO_HISTORY
  }
  const read = readable(context, asset)
  if (isResult(read)) {
    return read
  }
  const listed = (await context.history.listStates(asset)).find((state) => state.key === key)
  if (listed === undefined) {
    return { ok: false, text: NO_STATE }
  }
  const applied = await apply(
    context,
    'restorePipelineState',
    'state',
    (state) => actions.restoreState(state, { asset, snapshot: listed }),
    (_state, problem) => (problem === NO_ASSET.text.slice('asset: '.length) ? 'asset' : undefined),
  )
  return applied.ok ? { ok: true, value: { ok: true, seq: applied.seq } } : applied.result
}

/**
 * The argument `pictures.<index>` of the first picture that gives the problem, or no value for another problem.
 */
const pictureArgument = (
  state: PipelineState,
  args: RemovePicturesArgs,
  kept: ReadonlySet<string>,
  problem: string,
) => {
  if (!/^The picture | has no picture "/.test(problem)) {
    return undefined
  }
  const index = args.pictures.findIndex((_, at) => {
    const plan = actions.removePictures(state, { ...args, pictures: args.pictures.slice(0, at + 1) }, kept)
    return !plan.ok && plan.problem === problem
  })
  return index === -1 ? undefined : `pictures.${String(index)}`
}

export const removePictures: Tool<RemovePicturesArgs> = async (context, args) => {
  await context.history?.ready()
  const kept = keptOf(context, args.asset)
  const applied = await apply(
    context,
    'removePictures',
    'stage',
    (state) => actions.removePictures(state, args, kept),
    (state, problem) => pictureArgument(state, args, kept, problem),
  )
  return applied.ok ? { ok: true, value: { ok: true, seq: applied.seq } } : applied.result
}

export const promotePicture: Tool<PromotePictureArgs> = async (context, args) => {
  const applied = await apply(
    context,
    'promotePicture',
    'picture',
    (state) => actions.promotePicture(state, args, newPipelineId),
    (_state, problem) => (problem.includes(' has no picture "') ? 'picture' : undefined),
  )
  return applied.ok ?
      { ok: true, value: { ok: true, seq: applied.seq, asset: applied.made.asset, pipeline: applied.made.entity } }
    : applied.result
}

const planOf = (context: ToolContext, state: PipelineState, asset: Id | undefined): GarbagePlan =>
  garbagePlan(state, (held) => keptOf(context, held), asset)

export const collectGarbage: Tool<CollectGarbageArgs> = async (context, { asset, confirm }) => {
  await context.history?.ready()
  const read = readable(context, asset)
  if (isResult(read)) {
    return read
  }
  if (confirm !== true) {
    const plan = planOf(context, read, asset)
    const stageName = (held: Id, component: string) =>
      pipelineView(read, held)?.stages.find((stage) => stage.component === component)?.name ?? component
    return {
      ok: true,
      value: {
        count: plan.pictures.length,
        pictures: plan.pictures.map(({ asset: held, stage, label }) => ({ stage: stageName(held, stage), label })),
        entities: plan.entities.length,
        removed: false,
      },
    }
  }
  let made: GarbagePlan = { pictures: [], entities: [] }
  const applied = await apply(context, 'collectGarbage', 'asset', (state) => {
    made = planOf(context, state, asset)
    return actions.collectGarbage(state, made)
  })
  if (!applied.ok) {
    return applied.result
  }
  const count = made.pictures.length
  const entities = made.entities.length
  return { ok: true, value: { count, entities, removed: count + entities > 0, seq: applied.seq } }
}
