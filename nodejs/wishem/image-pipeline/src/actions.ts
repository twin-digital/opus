import {
  isNameField,
  meetsRequirement,
  nameFields,
  storeInputs,
  TASKS_STOP,
  type Component,
  type Entity,
  type FieldType,
  type FieldValue,
  type FieldWrite,
  type Id,
  type ImageItem,
  type NewComponent,
} from '@thrashplay/wishem-core'
import { SEND_INPUT, type EventValues } from '@thrashplay/wishem-scripts'
import { IMAGE_REQUIRES, imageType } from './definitions.js'
import { FILE_FIELDS, FILE_TYPE, RESULT_FIELDS, RESULT_TYPE } from './ids.js'
import { componentMark } from './mark.js'
import { itemsOf, pipelineOf, readPipeline, sizeText, type PipelineState, type StageView } from './read.js'
import type { Plan } from './run-plan.js'
import { STANDARD_FIELDS, type StageType, type StandardName } from './stage-types.js'

export type NewId = (kind: 'asset' | 'entity' | 'component') => Id

export interface Actions {
  newImageAsset(
    state: PipelineState,
    args: { source: 'empty' | 'file'; file?: string; name?: string },
    newId: NewId,
  ): Plan
  /**
   * The inputs of the rule R5 for one asset. The reconciler uses it.
   */
  adopt(state: PipelineState, asset: Id, newId: NewId): Plan
  setAssetSize(state: PipelineState, args: { asset: Id; width?: number; height?: number }): Plan
  addStage(state: PipelineState, args: { asset: Id; type: Id; position?: number }, newId: NewId): Plan
  removeStage(state: PipelineState, args: { asset: Id; stage: string }, newId: NewId): Plan
  moveStage(state: PipelineState, args: { asset: Id; stage: string; position: number }, newId: NewId): Plan
  setStage(
    state: PipelineState,
    args: {
      asset: Id
      stage: string
      enabled?: boolean
      name?: string
      settings?: Readonly<Record<string, FieldValue | null>>
    },
    newId: NewId,
  ): Plan
  runStage(state: PipelineState, args: { asset: Id; stage: string; values?: EventValues }, newId: NewId): Plan
  stopStage(state: PipelineState, args: { asset: Id; stage: string }): Plan
  selectOutput(
    state: PipelineState,
    args: { asset: Id; stage: string; pictures: readonly string[] },
    newId: NewId,
  ): Plan
}

const NO_PICTURE = 'The asset has no picture.'
const RESULT_IS_LAST = 'The result stage is always the last stage.'
const MAX_SIZE = 1024

const refuse = (problem: string): Plan => ({ ok: false, problem })

const planOf = (plan: Partial<Omit<Extract<Plan, { ok: true }>, 'ok'>>): Plan => ({
  ok: true,
  copy: [],
  inputs: [],
  made: {},
  ...plan,
})

const notStageType = (type: Id): Plan => refuse(`"${type}" is not a stage type.`)

/**
 * The first image component of an asset of the product with the IDs of its fields.
 */
const imageOf = ({ product }: PipelineState, asset: Id) => {
  for (const component of product.assets.find(({ id }) => id === asset)?.components ?? []) {
    const definition = product.definitions.find(({ id }) => id === component.type)
    const image = definition === undefined ? undefined : meetsRequirement(definition, IMAGE_REQUIRES)
    if (image?.ok === true) {
      return { target: component, fields: image.props }
    }
  }
  return undefined
}

/**
 * The ID of a standard field of a stage type, or the problem of the type.
 */
const standardField = (
  state: PipelineState,
  type: Id,
  label: string,
  name: StandardName,
): { id: Id } | { problem: string } => {
  const field = STANDARD_FIELDS.find((candidate) => candidate.name === name) as (typeof STANDARD_FIELDS)[number]
  const definition = state.workbench.definitions.find(({ id }) => id === type)
  const found = definition === undefined ? undefined : meetsRequirement(definition, [field])
  return found?.ok === true ?
      { id: found.props[name] }
    : { problem: `The stage type ${label} has no field "${name}" of the type ${field.type}.` }
}

interface Found {
  readonly entity: Entity
  readonly stages: readonly StageView[]
  readonly resultAt: number
  readonly size: string
}

const pipeline = (state: PipelineState, asset: Id): Found | undefined => {
  const view = readPipeline(state, asset)
  if (view === undefined) {
    return undefined
  }
  return {
    entity: state.workbench.entities.find(({ id }) => id === view.entity) as Entity,
    stages: view.stages,
    resultAt: view.stages.findIndex((stage) => stage.type === RESULT_TYPE && stage.enabled),
    size: sizeText(view.size),
  }
}

/**
 * Runs `plan` with the stage that `stage` names by its component ID, or else by its name.
 */
const atStage = (
  state: PipelineState,
  { asset, stage }: { asset: Id; stage: string },
  plan: (found: Found & { view: StageView; component: Component; isResult: boolean }) => Plan,
): Plan => {
  const found = pipeline(state, asset)
  if (found === undefined) {
    return refuse(NO_PICTURE)
  }
  const view =
    found.stages.find((candidate) => candidate.component === stage) ??
    found.stages.find((candidate) => candidate.name === stage)
  if (view === undefined) {
    return refuse(`The pipeline has no stage "${stage}".`)
  }
  const component = found.entity.components.find(({ id }) => id === view.component) as Component
  return plan({ ...found, view, component, isResult: found.stages.indexOf(view) === found.resultAt })
}

/**
 * The hashes of a setting value. A value of a wrong shape gives none, and the store refuses its write.
 */
const hashesOf = (type: FieldType, value: FieldValue | null): string[] => {
  const images: readonly unknown[] =
    type === 'bytes' ? [value]
    : type === 'image-list' ? itemsOf(value ?? undefined).map((item) => (item as ImageItem | null)?.image)
    : []
  return images.filter((image) => typeof image === 'string')
}

const componentIndex = (components: readonly Component[], stage: StageView): number =>
  components.findIndex(({ id }) => id === stage.component)

const isPosition = (position: number, last: number): boolean =>
  Number.isInteger(position) && position >= 0 && position <= last

const uniqueName = (label: string, stages: readonly StageView[]): string => {
  const taken = new Set(stages.map((stage) => stage.name))
  let name = label
  for (let number = 2; taken.has(name); number += 1) {
    name = `${label} ${number}`
  }
  return name
}

const fileStage = (id: Id, fields: Component['fields']): Component => ({
  id,
  type: FILE_TYPE,
  enabled: true,
  fields: { [FILE_FIELDS.name]: 'File', ...fields },
})

const resultStage = (id: Id, target: Id, fields: Component['fields'] = {}): Component => ({
  id,
  type: RESULT_TYPE,
  enabled: true,
  fields: { [RESULT_FIELDS.name]: 'Result', [RESULT_FIELDS.target]: target, ...fields },
})

const newImageAsset: Actions['newImageAsset'] = (state, { source, file, name = '' }, newId) => {
  const { definitions } = state.product
  const type = imageType(state.product)
  if (type === undefined) {
    return refuse('The product has no image type: a component type with the fields bytes, width, and height.')
  }
  if (source === 'file' && file === undefined) {
    return refuse('The source file needs a file.')
  }
  const asset = newId('asset')
  const entity = newId('entity')
  const target = newId('component')
  const components: NewComponent[] = [{ id: target, type: type.id, fields: {} }]
  const trimmed = name.trim()
  if (trimmed !== '') {
    const own = nameFields(
      { id: asset, enabled: true, components: [{ ...components[0], enabled: true }] },
      definitions,
    ).at(0)
    const nameType = definitions.find((definition) => definition.label.trim().toLowerCase() === 'name')
    const field = nameType?.fields.find(isNameField)
    if (own !== undefined) {
      components[0].fields[own.field] = trimmed
    } else if (nameType !== undefined && field !== undefined) {
      components.push({ id: newId('component'), type: nameType.id, fields: { [field.id]: trimmed } })
    } else {
      return refuse('The product has no field Name for the name of the asset.')
    }
  }
  const stages = [
    ...(source === 'file' ? [fileStage(newId('component'), { [FILE_FIELDS.file]: file as string })] : []),
    resultStage(newId('component'), target),
  ]
  return planOf({
    copy: source === 'file' ? [file as string] : [],
    // The pipeline is first: the rule R5 must not see the asset with no pipeline.
    inputs: [
      storeInputs().addEntity({ id: entity, components: stages }),
      storeInputs('product').addAsset({ id: asset, components }),
    ],
    made: { asset, entity },
  })
}

const adopt: Actions['adopt'] = (state, asset, newId) => {
  if (pipelineOf(state.product, state.workbench, asset) !== undefined) {
    return planOf({})
  }
  const image = imageOf(state, asset)
  if (image === undefined) {
    return refuse(NO_PICTURE)
  }
  const { target, fields } = image
  const entity = newId('entity')
  const picture = target.fields[fields.bytes]
  const plan = (copy: readonly string[], components: Component[]) =>
    planOf({ copy, inputs: [storeInputs().addEntity({ id: entity, components })], made: { entity } })
  if (typeof picture !== 'string') {
    return plan([], [resultStage(newId('component'), target.id)])
  }
  const [fileType, resultType] = [FILE_TYPE, RESULT_TYPE].map((id) =>
    state.stageTypes.find((type) => type.componentType === id),
  )
  if (fileType === undefined || resultType === undefined) {
    return notStageType(fileType === undefined ? FILE_TYPE : RESULT_TYPE)
  }
  const items: readonly ImageItem[] = [{ image: picture, notes: { run: 1, number: 1 } }]
  const width = target.fields[fields.width]
  const height = target.fields[fields.height]
  const made = (component: Component, { stage, props }: StageType, field: Id): Component => ({
    ...component,
    fields: { ...component.fields, [field]: componentMark(component, stage, props) },
  })
  const source = fileStage(newId('component'), {
    [FILE_FIELDS.file]: picture,
    [FILE_FIELDS.output]: items,
    [FILE_FIELDS.runs]: items,
    [FILE_FIELDS.run]: 1,
    [FILE_FIELDS.taken]: [],
  })
  const result = resultStage(newId('component'), target.id, {
    [RESULT_FIELDS.input]: items,
    [RESULT_FIELDS.output]: items,
    [RESULT_FIELDS.run]: 1,
    [RESULT_FIELDS.pushed]: picture,
    [RESULT_FIELDS.sized]: sizeText({
      ...(typeof width === 'number' ? { width } : {}),
      ...(typeof height === 'number' ? { height } : {}),
    }),
  })
  return plan([picture], [made(source, fileType, FILE_FIELDS.made), made(result, resultType, RESULT_FIELDS.made)])
}

const isSize = (value: number | undefined): value is number =>
  value !== undefined && Number.isInteger(value) && value >= 1 && value <= MAX_SIZE

const setAssetSize: Actions['setAssetSize'] = (state, { asset, width, height }) => {
  const image = pipelineOf(state.product, state.workbench, asset) ?? imageOf(state, asset)
  if (image === undefined) {
    return refuse(NO_PICTURE)
  }
  const clear = width === undefined && height === undefined
  if (!clear && !(isSize(width) && isSize(height))) {
    return refuse(`The size of the asset is not from 1 to ${MAX_SIZE} pixels.`)
  }
  const component = image.target.id
  const writes = (
    [
      [image.fields.width, width],
      [image.fields.height, height],
    ] as const
  ).map(([field, value]): FieldWrite =>
    value === undefined ?
      { type: 'clear-field', payload: { component, field } }
    : { type: 'set-field', payload: { component, field, value } },
  )
  return planOf({ inputs: [storeInputs('product').writeFields({ writes })] })
}

const addStage: Actions['addStage'] = (state, { asset, type, position }, newId) => {
  const found = pipeline(state, asset)
  if (found === undefined) {
    return refuse(NO_PICTURE)
  }
  const stageType = state.stageTypes.find((candidate) => candidate.componentType === type)
  if (stageType === undefined) {
    return notStageType(type)
  }
  if (type === RESULT_TYPE) {
    return refuse('The pipeline has one result stage.')
  }
  const nameField = standardField(state, type, stageType.label, 'name')
  if ('problem' in nameField) {
    return refuse(nameField.problem)
  }
  const at = position ?? found.resultAt
  if (!isPosition(at, found.resultAt)) {
    return refuse(RESULT_IS_LAST)
  }
  const component = newId('component')
  return planOf({
    inputs: [
      storeInputs().addComponent({
        entity: found.entity.id,
        component: { id: component, type, fields: { [nameField.id]: uniqueName(stageType.label, found.stages) } },
        index: componentIndex(found.entity.components, found.stages[at]),
      }),
    ],
    made: { component },
  })
}

const removeStage: Actions['removeStage'] = (state, args) =>
  atStage(state, args, ({ component, isResult }) =>
    isResult ?
      refuse('The result stage cannot be removed.')
    : planOf({ inputs: [storeInputs().removeComponent({ component: component.id })] }),
  )

// The store has no input that moves a component.
const moveStage: Actions['moveStage'] = (state, args) =>
  atStage(state, args, ({ entity, stages, view, component, isResult }) => {
    const others = stages.filter((stage) => stage !== view)
    const last = others.findIndex((stage) => stage.type === RESULT_TYPE && stage.enabled)
    if (isResult || !isPosition(args.position, last)) {
      return refuse(RESULT_IS_LAST)
    }
    const remaining = entity.components.filter(({ id }) => id !== component.id)
    return planOf({
      inputs: [
        storeInputs().removeComponent({ component: component.id }),
        storeInputs().addComponent({
          entity: entity.id,
          component,
          index: componentIndex(remaining, others[args.position]),
        }),
      ],
    })
  })

const setStage: Actions['setStage'] = (state, args) =>
  atStage(state, args, ({ stages, view, component, isResult }) => {
    const { enabled, name, settings = {} } = args
    if (isResult && enabled === false) {
      return refuse('The result stage cannot be turned off.')
    }
    const writes: FieldWrite[] = []
    const copy: string[] = []
    const write = (field: Id, value: FieldValue | null) => {
      writes.push(
        value === null ?
          { type: 'clear-field', payload: { component: component.id, field } }
        : { type: 'set-field', payload: { component: component.id, field, value } },
      )
    }
    if (name !== undefined) {
      if (stages.some((stage) => stage !== view && stage.name === name)) {
        return refuse(`The pipeline has a stage with the name "${name}".`)
      }
      const nameField = standardField(state, view.type, view.typeLabel, 'name')
      if ('problem' in nameField) {
        return refuse(nameField.problem)
      }
      write(nameField.id, name)
    }
    for (const [key, value] of Object.entries(settings)) {
      const setting = view.settings.find((candidate) => candidate.name === key)
      if (setting === undefined) {
        return refuse(`The stage type ${view.typeLabel} has no setting "${key}".`)
      }
      write(setting.field, value)
      copy.push(...hashesOf(setting.type, value))
    }
    const values = storeInputs().writeFields({ writes })
    const flag =
      enabled === undefined || enabled === component.enabled ?
        []
      : [storeInputs().setComponentEnabled({ component: component.id, enabled })]
    // A stage is turned off before its values change, and turned on after.
    return planOf({ copy, inputs: enabled === false ? [...flag, values] : [values, ...flag] })
  })

const runStage: Actions['runStage'] = (state, args) =>
  atStage(state, args, ({ view, component, size }) => {
    if (view.status === 'working') {
      return refuse(`The stage ${view.name} works.`)
    }
    const values = component.type === RESULT_TYPE ? { ...args.values, size } : args.values
    return planOf({
      inputs: [
        {
          type: SEND_INPUT,
          payload: { component: component.id, name: 'run', ...(values === undefined ? {} : { values }) },
        },
      ],
    })
  })

const stopStage: Actions['stopStage'] = (state, args) =>
  atStage(state, args, ({ component }) =>
    planOf({ inputs: [{ type: TASKS_STOP, payload: { component: component.id } }] }),
  )

const selectOutput: Actions['selectOutput'] = (state, args) =>
  atStage(state, args, ({ view, component }) => {
    const output = standardField(state, view.type, view.typeLabel, 'output')
    const runs = standardField(state, view.type, view.typeLabel, 'runs')
    if ('problem' in output) {
      return refuse(output.problem)
    }
    if ('problem' in runs) {
      return refuse(runs.problem)
    }
    const named = new Set(args.pictures)
    const missing = args.pictures.find(
      (picture) => !view.runs.some(({ image, label }) => image === picture || label === picture),
    )
    if (missing !== undefined) {
      return refuse(`The stage ${view.name} has no picture "${missing}".`)
    }
    // `view.runs` has the items of the field `runs` in their order, each with its label.
    const value = itemsOf(component.fields[runs.id]).filter((_, index) => {
      const { image, label } = view.runs[index]
      return named.has(image) || (label !== undefined && named.has(label))
    })
    return planOf({ inputs: [storeInputs().setField({ component: component.id, field: output.id, value })] })
  })

/**
 * Each action gives a plan from the state, and sends nothing.
 */
export const actions: Actions = {
  newImageAsset,
  adopt,
  setAssetSize,
  addStage,
  removeStage,
  moveStage,
  setStage,
  runStage,
  stopStage,
  selectOutput,
}
