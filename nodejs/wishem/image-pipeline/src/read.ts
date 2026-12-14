import {
  isEqual,
  meetsRequirement,
  taskView,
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
import { IMAGE_REQUIRES } from './definitions.js'
import { PIPELINE_FIELDS, PIPELINE_TYPE } from './ids.js'
import { componentMark, propsMark } from './mark.js'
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

export const itemsOf = (value: FieldValue | undefined): readonly ImageItem[] =>
  Array.isArray(value) ? (value as readonly ImageItem[]) : []

const textOf = (value: FieldValue | undefined): string => (typeof value === 'string' ? value : '')

const stageOf = (state: PipelineState, component: Component): Stage | undefined => {
  const type = state.stageTypes.find((candidate) => candidate.componentType === component.type)
  if (type === undefined) {
    return undefined
  }
  const definition = state.workbench.definitions.find((candidate) => candidate.id === component.type)
  const values: Partial<Record<StandardName, FieldValue>> = {}
  const problems: string[] = []
  for (const field of STANDARD_FIELDS) {
    const found = definition === undefined ? undefined : meetsRequirement(definition, [field])
    if (found?.ok === true) {
      values[field.name] = component.fields[found.props[field.name]]
    } else {
      problems.push(`The stage type ${type.label} has no field "${field.name}" of the type ${field.type}.`)
    }
  }
  return { component, type, definition, values, problems }
}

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
 * The first entity with one enabled pipeline component whose `target` is the component.
 */
const entityOf = (workbench: Model, target: Id): { entity: Entity; component: Component } | undefined => {
  for (const entity of workbench.entities) {
    const held = entity.components.filter((candidate) => candidate.enabled && candidate.type === PIPELINE_TYPE)
    if (held.length === 1 && held[0].fields[PIPELINE_FIELDS.target] === target) {
      return { entity, component: held[0] }
    }
  }
  return undefined
}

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
  const problems = new Set<string>()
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
  for (const component of entity.components) {
    const stage = component.type === PIPELINE_TYPE ? undefined : stageOf(state, component)
    if (stage === undefined) {
      continue
    }
    stages.push(viewOf(state, stage, feed))
    check(stage)
    if (component.enabled) {
      feed = stage
    }
  }
  check(last)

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
  }
}

/**
 * The pipeline of each image asset of the product that has one, in the order of the assets.
 */
export const readPipelines = (state: PipelineState): readonly PipelineView[] =>
  state.product.assets.flatMap((asset) => readPipeline(state, asset.id) ?? [])
