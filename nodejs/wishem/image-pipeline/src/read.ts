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
import { RESULT_FIELDS, RESULT_TYPE } from './ids.js'
import { componentMark, propsMark } from './mark.js'
import { STANDARD_FIELDS, type StageType, type StandardName } from './stage-types.js'

export interface PipelineState {
  readonly product: Model
  readonly workbench: Model
  /**
   * The part `tasks`.
   */
  readonly tasks: unknown
  readonly stageTypes: readonly StageType[]
}

export interface StageView {
  readonly component: Id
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
  readonly outOfDate: boolean
  /**
   * Out of date, and only the code part of the source hash differs.
   */
  readonly codeChanged: boolean
  readonly status: 'idle' | 'working' | 'failed' | 'interrupted'
  readonly progress?: string
  readonly error?: string
  readonly problem?: string
  readonly settings: readonly { field: Id; name: string; type: FieldType; value: FieldValue | undefined }[]
  readonly input: readonly StagePicture[]
  readonly output: readonly StagePicture[]
  readonly runs: readonly StagePicture[]
  readonly spent: number
}

export interface PipelineView {
  readonly asset: Id
  /**
   * The image component of the asset.
   */
  readonly target: Id
  readonly entity: Id
  readonly active?: string
  readonly size: { readonly width?: number; readonly height?: number }
  readonly settled: boolean
  readonly stages: readonly StageView[]
  readonly problems: readonly string[]
}

/**
 * The values that this module reads of a task entry of the part `tasks`.
 */
interface TaskEntry {
  readonly props?: Readonly<Record<string, PropValue>>
  readonly event?: { readonly values: Readonly<Record<string, PropValue>> } | null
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
    const isTarget = component.type === RESULT_TYPE && id === RESULT_FIELDS.target
    return field === undefined || standard.includes(name) || type.stage.state?.includes(name) || isTarget ?
        []
      : [{ field: id, name, type: field.type, value: component.fields[id] }]
  })
}

/**
 * The size of an asset as the result stage writes it into `sized`: empty with no value in one of the two fields.
 */
export const sizeText = ({ width, height }: PipelineView['size']): string =>
  width === undefined || height === undefined ? '' : `${width}x${height}`

const isOutOfDate = ({ component, type, values }: Stage, size: PipelineView['size']): boolean =>
  values.made !== componentMark(component, type) ||
  (component.type === RESULT_TYPE && textOf(component.fields[RESULT_FIELDS.sized]) !== sizeText(size))

const isCodeChanged = ({ component, type, values }: Stage): boolean => {
  const mark = componentMark(component, type)
  const [settings, input] = mark.split('/')
  const [madeSettings, madeInput] = textOf(values.made).split('/')
  return values.made !== mark && madeSettings === settings && madeInput === input
}

const viewOf = (state: PipelineState, stage: Stage, before: Stage | undefined, outOfDate: boolean): StageView => {
  const { component, type, values } = stage
  const task = taskView(state.tasks, component.id)
  const name = textOf(values.name)
  const problem = textOf(values.problem)
  return {
    component: component.id,
    type: component.type,
    typeLabel: type.label,
    name,
    builtIn: type.builtIn,
    cost: type.cost,
    ...(type.stage.cost === undefined ? {} : { price: type.stage.cost }),
    enabled: component.enabled,
    outOfDate,
    codeChanged: isCodeChanged(stage),
    status: task.status,
    ...(task.progress === null ? {} : { progress: task.progress }),
    ...(task.error === null ? {} : { error: task.error }),
    ...(problem === '' ? {} : { problem }),
    settings: settingsOf(stage),
    input: picturesOf(values.input, textOf(before?.values.name)),
    output: picturesOf(values.output, name),
    runs: picturesOf(values.runs, name),
    spent: typeof values.spent === 'number' ? values.spent : 0,
  }
}

/**
 * True when the task of the stage failed, and its props at that run give the mark that the component has now. For the
 * result stage, the value `size` of its event must also be the size of the asset.
 */
const failedAtMark = (tasks: unknown, { component, type }: Stage, size: PipelineView['size']): boolean => {
  if (taskView(tasks, component.id).status !== 'failed') {
    return false
  }
  const { props, event } = (tasks as Record<Id, TaskEntry>)[component.id]
  if (component.type === RESULT_TYPE && textOf(event?.values.size) !== sizeText(size)) {
    return false
  }
  return props !== undefined && propsMark(props, type) === componentMark(component, type)
}

export const pipelineOf = (product: Model, workbench: Model, asset: Id) => {
  const owner = product.assets.find((candidate) => candidate.id === asset)
  for (const component of owner?.components ?? []) {
    const definition = product.definitions.find((candidate) => candidate.id === component.type)
    const image = definition === undefined ? undefined : meetsRequirement(definition, IMAGE_REQUIRES)
    const entity = image?.ok === true ? entityOf(workbench, component.id) : undefined
    if (image?.ok === true && entity !== undefined) {
      return { entity, target: component, fields: image.props }
    }
  }
  return undefined
}

/**
 * The first entity with one enabled result stage whose `target` is the component.
 */
const entityOf = (workbench: Model, target: Id): Entity | undefined =>
  workbench.entities.find((entity) => {
    const results = entity.components.filter((component) => component.enabled && component.type === RESULT_TYPE)
    return results.length === 1 && results[0].fields[RESULT_FIELDS.target] === target
  })

/**
 * The pipeline of an image asset of the product, or no value.
 */
export const readPipeline = (state: PipelineState, asset: Id): PipelineView | undefined => {
  const pipeline = pipelineOf(state.product, state.workbench, asset)
  if (pipeline === undefined) {
    return undefined
  }
  const { entity, target, fields } = pipeline
  const active = target.fields[fields.bytes]
  const width = target.fields[fields.width]
  const height = target.fields[fields.height]
  const size = {
    ...(typeof width === 'number' ? { width } : {}),
    ...(typeof height === 'number' ? { height } : {}),
  }

  let settled = true
  let feed: Stage | undefined
  const stages: StageView[] = []
  const problems = new Set<string>()
  for (const component of entity.components) {
    const stage = stageOf(state, component)
    if (stage === undefined) {
      continue
    }
    const outOfDate = isOutOfDate(stage, size)
    const view = viewOf(state, stage, feed, outOfDate)
    stages.push(view)
    stage.problems.forEach((problem) => problems.add(problem))
    if (view.status === 'working') {
      settled = false
    }
    if (component.enabled) {
      if (!isEqual(itemsOf(stage.values.input), itemsOf(feed?.values.output))) {
        settled = false
      }
      if (outOfDate && !stage.type.cost && !failedAtMark(state.tasks, stage, size)) {
        settled = false
      }
      feed = stage
    }
  }

  return {
    asset,
    target: target.id,
    entity: entity.id,
    ...(typeof active === 'string' ? { active } : {}),
    size,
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
