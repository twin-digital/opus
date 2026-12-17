import {
  isEqual,
  meetsRequirement,
  taskView,
  type AssetFilesPart,
  type Component,
  type ComponentTypeDefinition,
  type Entity,
  type FieldType,
  type FieldValue,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import type { PropValue, StagePicture } from '@thrashplay/wishem-scripts'
import { pipelineCost } from './cost.js'
import { IMAGE_REQUIRES } from './definitions.js'
import { FILE_FIELDS, FILE_TYPE, PIPELINE_FIELDS, PIPELINE_TYPE } from './ids.js'
import { componentMark, propsMark } from './mark.js'
import { followsOf, loopIn, referenceSettingsOf, type GraphNode, type ReferenceGraph } from './references.js'
import { STANDARD_FIELDS, type StageType, type StandardName } from './stage-types.js'

export interface PipelineState {
  readonly product: Model
  readonly workbench: Model
  /**
   * The part `tasks`.
   */
  readonly tasks: unknown
  /**
   * `digest` of the part `update`: the script set that is loaded.
   */
  readonly digest: string
  /**
   * The part `product-asset-files`.
   */
  readonly files: AssetFilesPart
  readonly stageTypes: readonly StageType[]
}

/**
 * What a stage and a pipeline component have in common.
 */
export interface RunView {
  readonly component: Id
  readonly outOfDate: boolean
  /**
   * Out of date, and only the code part of the source hash differs.
   */
  readonly codeChanged: boolean
  readonly status: 'idle' | 'working' | 'failed' | 'interrupted'
  readonly progress?: string
  readonly error?: string
  readonly problem?: string
  readonly input: readonly StagePicture[]
  readonly output: readonly StagePicture[]
  readonly runs: readonly StagePicture[]
  readonly spent: number
}

export interface StageView extends RunView {
  readonly type: Id
  readonly typeLabel: string
  readonly name: string
  readonly builtIn: boolean
  /**
   * The script of the type has a secret.
   */
  readonly cost: boolean
  /**
   * The key `cost` of the sidecar: the price of one run in US dollars.
   */
  readonly price?: number
  readonly enabled: boolean
  readonly settings: readonly { field: Id; name: string; type: FieldType; value: FieldValue | undefined }[]
  /**
   * The state fields of the stage type (`stage.state` of the sidecar) that have a value.
   */
  readonly state?: Readonly<Record<string, FieldValue>>
  /**
   * The items of each reference setting.
   */
  readonly references: readonly { setting: string; items: readonly StagePicture[] }[]
}

export interface PipelineView {
  readonly asset: Id
  /**
   * The image component of the asset.
   */
  readonly target: Id
  readonly entity: Id
  readonly active?: string
  /**
   * The size of the pipeline component.
   */
  readonly size: { readonly width?: number; readonly height?: number }
  /**
   * The color of the blank picture.
   */
  readonly blank: string
  readonly pick?: string
  /**
   * The pipeline component.
   */
  readonly result: RunView
  readonly settled: boolean
  /**
   * Also a disabled stage.
   */
  readonly stages: readonly StageView[]
  readonly problems: readonly string[]
  /**
   * What the stages spent, in US dollars.
   */
  readonly cost: number
}

/**
 * The values that this module reads of a task entry of the part `tasks`.
 */
interface TaskEntry {
  readonly digest: string
  readonly props?: Readonly<Record<string, PropValue>>
}

/**
 * A stage component with its type and the values of its standard fields.
 */
interface Stage {
  readonly component: Component
  readonly type: StageType
  readonly definition: ComponentTypeDefinition | undefined
  readonly values: Partial<Readonly<Record<StandardName, FieldValue>>>
  readonly problems: readonly string[]
}

/**
 * The first path of the asset, or else the ID of the asset.
 */
export const fileOfAsset = (files: AssetFilesPart, asset: Id): string =>
  (files as Partial<AssetFilesPart>)[asset]?.[0] ?? asset

export const itemsOf = (value: FieldValue | undefined): readonly ImageItem[] =>
  Array.isArray(value) ? (value as readonly ImageItem[]) : []

const textOf = (value: FieldValue | undefined): string => (typeof value === 'string' ? value : '')

/**
 * The type of a component, the values of its standard fields, and the problem of each field that the type does not
 * have, then of a stage whose type has no script.
 */
const checkedOf = (state: PipelineState, component: Component) => {
  const type = state.stageTypes.find((candidate) => candidate.componentType === component.type)
  const definition = state.workbench.definitions.find((candidate) => candidate.id === component.type)
  const label = definition?.label ?? component.type
  const values: Partial<Record<StandardName, FieldValue>> = {}
  const problems: string[] = []
  for (const field of STANDARD_FIELDS) {
    const found = definition === undefined ? undefined : meetsRequirement(definition, [field])
    if (found?.ok === true) {
      values[field.name] = component.fields[found.props[field.name]]
    } else {
      problems.push(`The stage type ${label} has no field "${field.name}" of the type ${field.type}.`)
    }
  }
  if (type === undefined) {
    problems.push(`The stage ${textOf(values.name)} has no stage type. Its script is gone.`)
  }
  return { type, definition, values, problems }
}

const stageOf = (state: PipelineState, component: Component): Stage | undefined => {
  const { type, ...checked } = checkedOf(state, component)
  return type === undefined ? undefined : { component, type, ...checked }
}

/**
 * The IDs of the field `stages` of a pipeline component, in their order.
 */
export const listOf = (component: Component): readonly Id[] => {
  const value = component.fields[PIPELINE_FIELDS.stages]
  return Array.isArray(value) ? (value as readonly Id[]) : []
}

/**
 * The components of the entities of a model, by their IDs.
 */
export const componentsOf = (model: Model): ReadonlyMap<Id, Component> =>
  new Map(model.entities.flatMap((entity) => entity.components).map((component) => [component.id, component]))

/**
 * The pictures of a list, each with its label when `stageName` and its notes give one.
 */
const picturesOf = (value: FieldValue | undefined, stageName: string): readonly StagePicture[] =>
  itemsOf(value).map(({ image, notes }) => {
    const { run, number } = notes
    return stageName !== '' && typeof run === 'number' && typeof number === 'number' ?
        { image, label: `${stageName} ${run}.${number}`, notes }
      : { image, notes }
  })

const settingsOf = ({ component, type, definition }: Stage): StageView['settings'] => {
  const standard: readonly string[] = STANDARD_FIELDS.map(({ name }) => name)
  return Object.entries(type.props).flatMap(([name, id]) => {
    const field = definition?.fields.find((candidate) => candidate.id === id)
    return field === undefined || standard.includes(name) || type.stage.state?.includes(name) ?
        []
      : [{ field: id, name, type: field.type, value: component.fields[id] }]
  })
}

const stateOf = ({ component, type }: Stage): Readonly<Record<string, FieldValue>> =>
  Object.fromEntries(
    (type.stage.state ?? []).flatMap((name) => {
      const id = type.props[name]
      return Object.hasOwn(component.fields, id) ? [[name, component.fields[id]] as const] : []
    }),
  )

const isOutOfDate = ({ component, type, values }: Stage): boolean => values.made !== componentMark(component, type)

const isCodeChanged = ({ component, type, values }: Stage): boolean => {
  const mark = componentMark(component, type)
  const [settings, input] = mark.split('/')
  const [madeSettings, madeInput] = textOf(values.made).split('/')
  return values.made !== mark && madeSettings === settings && madeInput === input
}

const runViewOf = (state: PipelineState, stage: Stage, before: Stage | undefined): RunView => {
  const { component, values } = stage
  const task = taskView(state.tasks, component.id)
  const problem = textOf(values.problem)
  return {
    component: component.id,
    outOfDate: isOutOfDate(stage),
    codeChanged: isCodeChanged(stage),
    status: task.status,
    ...(task.progress === null ? {} : { progress: task.progress }),
    ...(task.error === null ? {} : { error: task.error }),
    ...(problem === '' ? {} : { problem }),
    input: picturesOf(values.input, textOf(before?.values.name)),
    output: picturesOf(values.output, textOf(values.name)),
    runs: picturesOf(values.runs, textOf(values.name)),
    spent: typeof values.spent === 'number' ? values.spent : 0,
  }
}

const viewOf = (state: PipelineState, stage: Stage, before: Stage | undefined): StageView => {
  const { component, type, values } = stage
  const fields = stateOf(stage)
  return {
    ...runViewOf(state, stage, before),
    type: component.type,
    typeLabel: type.label,
    name: textOf(values.name),
    builtIn: type.builtIn,
    cost: type.cost,
    ...(type.stage.cost === undefined ? {} : { price: type.stage.cost }),
    enabled: component.enabled,
    settings: settingsOf(stage),
    ...(Object.keys(fields).length === 0 ? {} : { state: fields }),
    references: referenceSettingsOf(component, type).map(({ setting, items }) => ({
      setting,
      items: picturesOf(items, ''),
    })),
  }
}

/**
 * True when the last task of the component failed or was interrupted, it ran the script set that is loaded now, and
 * its props at that run give the source hash that the component has now.
 */
const stoppedAtMark = ({ tasks, digest }: PipelineState, { component, type }: Stage): boolean => {
  const { status } = taskView(tasks, component.id)
  if (status !== 'failed' && status !== 'interrupted') {
    return false
  }
  const entry = (tasks as Record<Id, TaskEntry>)[component.id]
  const { props } = entry
  return entry.digest === digest && props !== undefined && propsMark(props, type) === componentMark(component, type)
}

export const pipelineOf = (product: Model, workbench: Model, asset: Id) => {
  const owner = product.assets.find((candidate) => candidate.id === asset)
  for (const component of owner?.components ?? []) {
    const definition = product.definitions.find((candidate) => candidate.id === component.type)
    const image = definition === undefined ? undefined : meetsRequirement(definition, IMAGE_REQUIRES)
    const found = image?.ok === true ? entityOf(workbench, component.id) : undefined
    if (image?.ok === true && found !== undefined) {
      return { ...found, target: component, fields: image.props }
    }
  }
  return undefined
}

/**
 * The `file` field of the first stage of the pipeline of an asset, when that stage is a `File` stage. Else no value.
 */
export const fileStageOf = (
  product: Model,
  workbench: Model,
  asset: Id,
): { readonly component: Id; readonly field: Id } | undefined => {
  const found = pipelineOf(product, workbench, asset)
  const first = found?.entity.components.find((candidate) => candidate.id === listOf(found.component)[0])
  const isFile = first?.type === FILE_TYPE && first.enabled
  return isFile ? { component: first.id, field: FILE_FIELDS.file } : undefined
}

/**
 * The one enabled pipeline component of an entity, or no value.
 */
const pipelineComponentOf = (entity: Entity): Component | undefined => {
  const held = entity.components.filter((candidate) => candidate.enabled && candidate.type === PIPELINE_TYPE)
  return held.length === 1 ? held[0] : undefined
}

/**
 * The first entity with one enabled pipeline component whose `target` is the component.
 */
const entityOf = (workbench: Model, target: Id): { entity: Entity; component: Component } | undefined => {
  for (const entity of workbench.entities) {
    const component = pipelineComponentOf(entity)
    if (component?.fields[PIPELINE_FIELDS.target] === target) {
      return { entity, component }
    }
  }
  return undefined
}

/**
 * The asset of the first pipeline before the entity that has each stage. A pipeline whose asset is gone has none.
 */
const claimedBefore = (
  state: PipelineState,
  before: Entity,
  components: ReadonlyMap<Id, Component>,
): ReadonlyMap<Id, Id> => {
  const assetOf = new Map(
    state.product.assets.flatMap((asset) => asset.components.map((component) => [component.id, asset.id] as const)),
  )
  const claimed = new Map<Id, Id>()
  for (const entity of state.workbench.entities) {
    if (entity.id === before.id) {
      break
    }
    const own = pipelineComponentOf(entity)
    const asset = own && assetOf.get(own.fields[PIPELINE_FIELDS.target] as Id)
    if (own === undefined || asset === undefined) {
      continue
    }
    for (const id of listOf(own)) {
      const component = components.get(id)
      const isStage =
        component !== undefined && component.type !== PIPELINE_TYPE && checkedOf(state, component).problems.length === 0
      if (isStage && !claimed.has(id)) {
        claimed.set(id, asset)
      }
    }
  }
  return claimed
}

/**
 * The stages of the list of a pipeline, in its order, and the problem of each item that is not a stage. An item whose
 * component is gone has no problem.
 */
const listedStages = (state: PipelineState, entity: Entity, own: Component) => {
  const components = componentsOf(state.workbench)
  const ofProduct = new Set(
    [...state.product.entities, ...state.product.assets].flatMap((held) => held.components.map(({ id }) => id)),
  )
  const claimed = claimedBefore(state, entity, components)
  const stages: Stage[] = []
  const problems: string[] = []
  for (const id of listOf(own)) {
    if (ofProduct.has(id)) {
      problems.push('The stage list names a component of the product.')
      continue
    }
    const component = components.get(id)
    if (component === undefined) {
      continue
    }
    if (component.type === PIPELINE_TYPE) {
      problems.push('The stage list names a pipeline.')
      continue
    }
    const { type, ...checked } = checkedOf(state, component)
    const asset = claimed.get(id)
    if (asset !== undefined) {
      const file = fileOfAsset(state.files, asset)
      problems.push(`The stage ${textOf(checked.values.name)} is a stage of the pipeline of ${file} too.`)
    } else if (type === undefined || checked.problems.length > 0) {
      problems.push(checked.problems[0])
    } else {
      stages.push({ component, type, ...checked })
    }
  }
  return { stages, problems }
}

/**
 * The text of a loop of references, from the asset of the reference back to it.
 */
export const loopProblem = (files: AssetFilesPart, loop: readonly Id[]): string => {
  const names = loop.map((asset) => fileOfAsset(files, asset))
  return `The reference to ${names[1]} makes a loop: ${names.join(' → ')}.`
}

/**
 * The components of the pipelines of the image assets of the product, with their dependencies.
 */
export const referenceGraph = (state: PipelineState): ReferenceGraph => {
  const graph = new Map<Id, GraphNode>()
  for (const { id: asset } of state.product.assets) {
    const pipeline = pipelineOf(state.product, state.workbench, asset)
    if (pipeline === undefined || stageOf(state, pipeline.component) === undefined) {
      continue
    }
    let before: Id | undefined
    for (const { component, type } of listedStages(state, pipeline.entity, pipeline.component).stages) {
      const follows = referenceSettingsOf(component, type).flatMap(({ items }) =>
        items.flatMap((item) => followsOf(item) ?? []),
      )
      graph.set(component.id, { asset, follows, ...(before === undefined ? {} : { before }) })
      before = component.id
    }
    graph.set(pipeline.component.id, { asset, follows: [], ...(before === undefined ? {} : { before }) })
  }
  return graph
}

/**
 * The loop that a reference of the component `from` to the component `to` would close, as the IDs of the assets of their
 * pipelines, or no value.
 */
export const referenceLoop = (state: PipelineState, from: Id, to: Id): readonly Id[] | undefined =>
  loopIn(referenceGraph(state), from, to)

/**
 * The problem of each reference of the stages: a followed component that is gone, or a loop.
 */
const referenceProblems = (state: PipelineState, stages: readonly Stage[]): readonly string[] => {
  const followed = stages.flatMap(({ component, type }) =>
    referenceSettingsOf(component, type).flatMap(({ items }) =>
      items.flatMap((item) => {
        const follows = followsOf(item)
        return follows === undefined ? [] : [{ from: component.id, to: follows, name: textOf(item.notes.name) }]
      }),
    ),
  )
  if (followed.length === 0) {
    return []
  }
  const graph = referenceGraph(state)
  return followed.flatMap(({ from, to, name }) => {
    if (!graph.has(to)) {
      return [`The reference ${name} names an asset that is gone.`]
    }
    const loop = loopIn(graph, from, to)
    return loop === undefined ? [] : [loopProblem(state.files, loop)]
  })
}

/**
 * The problem of a pipeline whose restore left the hold set.
 */
export const RESTORE_OPEN = 'A restore did not end.'

/**
 * The pipeline of an image asset of the product, or no value. No value also when the type `Pipeline` is not loaded.
 */
export const readPipeline = (state: PipelineState, asset: Id): PipelineView | undefined => {
  const pipeline = pipelineOf(state.product, state.workbench, asset)
  const last = pipeline === undefined ? undefined : stageOf(state, pipeline.component)
  if (pipeline === undefined || last === undefined) {
    return undefined
  }
  const { entity, target, fields, component: own } = pipeline
  const active = target.fields[fields.bytes]
  const width = own.fields[PIPELINE_FIELDS.width]
  const height = own.fields[PIPELINE_FIELDS.height]
  const blank = own.fields[PIPELINE_FIELDS.blank]
  const pick = own.fields[PIPELINE_FIELDS.pick]

  let settled = true
  let feed: Stage | undefined
  const listed = listedStages(state, entity, own)
  const problems = new Set(listed.problems)
  if (own.fields[PIPELINE_FIELDS.hold] === true) {
    problems.add(RESTORE_OPEN)
  }
  const check = (stage: Stage) => {
    stage.problems.forEach((problem) => problems.add(problem))
    if (taskView(state.tasks, stage.component.id).status === 'working') {
      settled = false
    }
    if (!stage.component.enabled) {
      return
    }
    if (!isEqual(itemsOf(stage.values.input), itemsOf(feed?.values.output))) {
      settled = false
    }
    if (isOutOfDate(stage) && !stage.type.cost && !stoppedAtMark(state, stage)) {
      settled = false
    }
  }

  const stages: StageView[] = []
  for (const stage of listed.stages) {
    stages.push(viewOf(state, stage, feed))
    check(stage)
    if (stage.component.enabled) {
      feed = stage
    }
  }
  check(last)
  referenceProblems(state, listed.stages).forEach((problem) => problems.add(problem))

  return {
    asset,
    target: target.id,
    entity: entity.id,
    ...(typeof active === 'string' ? { active } : {}),
    size: {
      ...(typeof width === 'number' ? { width } : {}),
      ...(typeof height === 'number' ? { height } : {}),
    },
    blank: typeof blank === 'string' ? blank : '#ff00ff',
    ...(typeof pick === 'string' ? { pick } : {}),
    result: runViewOf(state, last, feed),
    settled,
    stages,
    problems: [...problems],
    cost: pipelineCost({ stages }),
  }
}

/**
 * The pipeline of each image asset of the product that has one, in the order of the assets.
 */
export const readPipelines = (state: PipelineState): readonly PipelineView[] =>
  state.product.assets.flatMap((asset) => readPipeline(state, asset.id) ?? [])
