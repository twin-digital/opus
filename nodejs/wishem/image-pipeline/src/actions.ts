import {
  isNameField,
  meetsRequirement,
  storeInputs,
  TASKS_STOP,
  type Component,
  type FieldType,
  type FieldValue,
  type FieldWrite,
  type Id,
  type ImageItem,
  type NewComponent,
} from '@thrashplay/wishem-core'
import { SEND_INPUT, type EventValues } from '@thrashplay/wishem-scripts'
import { IMAGE_REQUIRES, imageType } from './definitions.js'
import type { GarbagePlan } from './garbage.js'
import {
  ASSET_TYPE,
  FILE_FIELDS,
  FILE_TYPE,
  GENERATE_FIELDS,
  GENERATE_TYPE,
  PIPELINE_FIELDS,
  PIPELINE_TYPE,
} from './ids.js'
import { componentMark } from './mark.js'
import {
  componentsOf,
  fileOfAsset,
  itemsOf,
  listOf,
  loopProblem,
  pipelineOf,
  readPipeline,
  readPipelines,
  referenceLoop,
  type PipelineState,
  type PipelineView,
  type StageView,
} from './read.js'
import { followsOf, REFERENCE_NAME_LIMIT, referenceSettingsOf, type ReferenceArg } from './references.js'
import { restoreState, type RestorableState } from './restore.js'
import type { Input, Plan } from './run-plan.js'
import { STANDARD_FIELDS, type StageType, type StandardName } from './stage-types.js'

export type NewId = (kind: 'asset' | 'entity' | 'component' | 'componentType' | 'field') => Id

export interface Actions {
  newImageAsset(
    state: PipelineState,
    args: { source: 'empty' | 'file' | 'generate'; file?: string; name?: string; width?: number; height?: number },
    newId: NewId,
  ): Plan
  /**
   * The inputs of the rule R5 for one asset. The reconciler uses it.
   */
  adopt(state: PipelineState, asset: Id, newId: NewId): Plan
  /**
   * Writes the settings of the pipeline component. A value `null` clears the field.
   */
  setResult(
    state: PipelineState,
    args: { asset: Id; width?: number | null; height?: number | null; blank?: string | null; pick?: string | null },
  ): Plan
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
  /**
   * With no `stage`, the pipeline component.
   */
  runStage(state: PipelineState, args: { asset: Id; stage?: string; values?: EventValues }, newId: NewId): Plan
  /**
   * With no `stage`, the pipeline component.
   */
  stopStage(state: PipelineState, args: { asset: Id; stage?: string }): Plan
  /**
   * Writes the source hash of a stage into its field `made`, with no run.
   */
  keepOutput(state: PipelineState, args: { asset: Id; stage: string }): Plan
  selectOutput(
    state: PipelineState,
    args: { asset: Id; stage: string; pictures: readonly string[] },
    newId: NewId,
  ): Plan
  /**
   * Writes the items of a reference setting. With no `setting`, the first reference setting of the stage type.
   */
  setReferences(
    state: PipelineState,
    args: { asset: Id; stage: string; setting?: string; references: readonly ReferenceArg[] },
    newId: NewId,
  ): Plan
  /**
   * Gives back the pipeline and the picture of a state of the asset, under a hold of the reconciler.
   */
  restoreState(state: PipelineState, args: { asset: Id; snapshot: RestorableState }): Plan
  /**
   * Removes pictures of `runs` of one stage. `kept` has the hashes of the states of the history of the asset. A picked
   * picture and a picture of a state need `force`.
   */
  removePictures(
    state: PipelineState,
    args: { asset: Id; stage: string; pictures: readonly string[]; force?: boolean },
    kept: ReadonlySet<string>,
  ): Plan
  /**
   * Removes each picture and each entity of the plan.
   */
  collectGarbage(state: PipelineState, plan: GarbagePlan): Plan
  /**
   * Adds an image asset with a picture of a stage, which stays in its stage.
   */
  promotePicture(
    state: PipelineState,
    args: { asset: Id; stage: string; picture: string; name?: string },
    newId: NewId,
  ): Plan
}

const NO_PICTURE = 'The asset has no picture.'
const RESULT_NAME = 'Result'
const MAX_SIZE = 1024

const refuse = (problem: string): Plan => ({ ok: false, problem })

const SIZE_PROBLEM = `The size is not from 1 to ${MAX_SIZE} pixels.`

const isSize = (value: number | undefined): value is number =>
  value !== undefined && Number.isInteger(value) && value >= 1 && value <= MAX_SIZE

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
export const imageOf = ({ product }: PipelineState, asset: Id) => {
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
export const standardField = (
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

/**
 * The ID of a standard field of the type of a stage. A stage has each of them.
 */
const stageFieldId = (state: PipelineState, { type, typeLabel }: StageView, name: StandardName): Id =>
  (standardField(state, type, typeLabel, name) as { id: Id }).id

interface Found {
  readonly view: PipelineView
  readonly stages: readonly StageView[]
  /**
   * The field `stages` of the pipeline component, also with the items that are not stages.
   */
  readonly list: readonly Id[]
}

const componentOf = (state: PipelineState, id: Id): Component => componentsOf(state.workbench).get(id) as Component

const pipeline = (state: PipelineState, asset: Id): Found | undefined => {
  const view = readPipeline(state, asset)
  if (view === undefined) {
    return undefined
  }
  return { view, stages: view.stages, list: listOf(componentOf(state, view.result.component)) }
}

const writeList = ({ view }: Found, list: readonly Id[]) =>
  storeInputs().writeFields({
    writes: [
      {
        type: 'set-field',
        payload: { component: view.result.component, field: PIPELINE_FIELDS.stages, value: list },
      },
    ],
  })

/**
 * The list with the ID before the stage at the position of `stages`, or at the end.
 */
const listedAt = (list: readonly Id[], stages: readonly StageView[], position: number, id: Id): readonly Id[] => {
  const index = position === stages.length ? list.length : list.indexOf(stages[position].component)
  return [...list.slice(0, index), id, ...list.slice(index)]
}

/**
 * Runs `plan` with the stage that `stage` names by its component ID, or else by its name.
 */
const atStage = (
  state: PipelineState,
  { asset, stage }: { asset: Id; stage: string },
  plan: (found: { found: Found; view: StageView; component: Component }) => Plan,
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
  return plan({ found, view, component: componentOf(state, view.component) })
}

/**
 * As `atStage`, and with no `stage` for the pipeline component.
 */
const atRun = (
  state: PipelineState,
  { asset, stage }: { asset: Id; stage?: string },
  plan: (found: { component: Id; name: string; status: StageView['status'] }) => Plan,
): Plan => {
  if (stage !== undefined) {
    return atStage(state, { asset, stage }, ({ view }) => plan(view))
  }
  const found = pipeline(state, asset)
  if (found === undefined) {
    return refuse(NO_PICTURE)
  }
  const { component, status } = found.view.result
  return plan({ component, name: RESULT_NAME, status })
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

/**
 * The problem of a position that is not from 0 to `last`, or no value.
 */
const positionProblem = (position: number, last: number): string | undefined =>
  Number.isInteger(position) && position >= 0 && position <= last ? undefined : `The position is not from 0 to ${last}.`

const uniqueName = (label: string, stages: readonly StageView[]): string => {
  const taken = new Set([RESULT_NAME, ...stages.map((stage) => stage.name)])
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

const generateStage = (id: Id): Component => ({
  id,
  type: GENERATE_TYPE,
  enabled: true,
  fields: { [GENERATE_FIELDS.name]: 'Generate' },
})

const pipelineComponent = (id: Id, target: Id, fields: Component['fields'] = {}): Component => ({
  id,
  type: PIPELINE_TYPE,
  enabled: true,
  fields: { [PIPELINE_FIELDS.name]: RESULT_NAME, [PIPELINE_FIELDS.target]: target, ...fields },
})

const newImageAsset: Actions['newImageAsset'] = (state, { source, file, name = '', width, height }, newId) => {
  const { definitions } = state.product
  const type = imageType(state.product)
  if (type === undefined) {
    return refuse('The product has no image type: a component type with the fields bytes, width, and height.')
  }
  if (source === 'file' && file === undefined) {
    return refuse('The source file needs a file.')
  }
  const sized = width !== undefined || height !== undefined
  if (sized && !(isSize(width) && isSize(height))) {
    return refuse(SIZE_PROBLEM)
  }
  const size: Component['fields'] =
    sized ? { [PIPELINE_FIELDS.width]: width as number, [PIPELINE_FIELDS.height]: height as number } : {}
  const trimmed = name.trim()
  const nameType = definitions.find((definition) => definition.label.trim().toLowerCase() === 'name')
  if (trimmed !== '' && nameType !== undefined && !nameType.fields.some(isNameField)) {
    return refuse('The component type Name has no field Name.')
  }
  const asset = newId('asset')
  const entity = newId('entity')
  const target = newId('component')
  const components: NewComponent[] = [{ id: target, type: type.id, fields: {} }]
  const naming =
    trimmed === '' ?
      []
    : [
        storeInputs('product').setAssetName({
          asset,
          name: trimmed,
          ids: { componentType: newId('componentType'), field: newId('field'), component: newId('component') },
        }),
      ]
  const stages =
    source === 'file' ? [fileStage(newId('component'), { [FILE_FIELDS.file]: file as string })]
    : source === 'generate' ? [generateStage(newId('component'))]
    : []
  const parts = [
    ...stages,
    pipelineComponent(newId('component'), target, { [PIPELINE_FIELDS.stages]: stages.map(({ id }) => id), ...size }),
  ]
  return planOf({
    copy: source === 'file' ? [file as string] : [],
    // The pipeline is first: the rule R5 must not see the asset with no pipeline.
    inputs: [
      storeInputs().addEntity({ id: entity, components: parts }),
      storeInputs('product').addAsset({ id: asset, components }),
      ...naming,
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
    return plan([], [pipelineComponent(newId('component'), target.id, { [PIPELINE_FIELDS.stages]: [] })])
  }
  const [fileType, pipelineType] = [FILE_TYPE, PIPELINE_TYPE].map((id) =>
    state.stageTypes.find((type) => type.componentType === id),
  )
  if (fileType === undefined || pipelineType === undefined) {
    return notStageType(fileType === undefined ? FILE_TYPE : PIPELINE_TYPE)
  }
  const items: readonly ImageItem[] = [{ image: picture, notes: { run: 1, number: 1 } }]
  const made = (component: Component, type: StageType, field: Id): Component => ({
    ...component,
    fields: { ...component.fields, [field]: componentMark(component, type) },
  })
  const source = fileStage(newId('component'), {
    [FILE_FIELDS.file]: picture,
    [FILE_FIELDS.output]: items,
    [FILE_FIELDS.runs]: items,
    [FILE_FIELDS.run]: 1,
    [FILE_FIELDS.taken]: [],
  })
  const result = pipelineComponent(newId('component'), target.id, {
    [PIPELINE_FIELDS.stages]: [source.id],
    [PIPELINE_FIELDS.input]: items,
    [PIPELINE_FIELDS.output]: items,
    [PIPELINE_FIELDS.runs]: items,
    [PIPELINE_FIELDS.run]: 1,
    [PIPELINE_FIELDS.taken]: items,
    [PIPELINE_FIELDS.pushed]: picture,
  })
  return plan([picture], [made(source, fileType, FILE_FIELDS.made), made(result, pipelineType, PIPELINE_FIELDS.made)])
}

const setResult: Actions['setResult'] = (state, { asset, width, height, blank, pick }) => {
  const found = pipeline(state, asset)
  if (found === undefined) {
    return refuse(NO_PICTURE)
  }
  const { size, result } = found.view
  if (width !== undefined || height !== undefined) {
    // The size after the write: a value that the caller does not give stays.
    const next = [width === undefined ? size.width : width, height === undefined ? size.height : height]
    const given = [width, height].filter((value) => typeof value === 'number')
    const empty = next.filter((value) => value === undefined || value === null).length
    if (!given.every(isSize) || empty === 1) {
      return refuse(SIZE_PROBLEM)
    }
  }
  if (typeof blank === 'string' && !/^#[0-9a-f]{6}$/i.test(blank)) {
    return refuse('The color of the blank picture is not of the form #rrggbb.')
  }
  if (typeof pick === 'string' && !result.input.some(({ image }) => image === pick)) {
    return refuse(`The picture ${pick} is not an input of the result.`)
  }
  const component = result.component
  const writes = (
    [
      [PIPELINE_FIELDS.width, width],
      [PIPELINE_FIELDS.height, height],
      [PIPELINE_FIELDS.blank, blank],
      [PIPELINE_FIELDS.pick, pick],
    ] as const
  ).flatMap(([field, value]): FieldWrite[] =>
    value === undefined ? []
    : value === null ? [{ type: 'clear-field', payload: { component, field } }]
    : [{ type: 'set-field', payload: { component, field, value } }],
  )
  return planOf({ inputs: writes.length === 0 ? [] : [storeInputs().writeFields({ writes })] })
}

const addStage: Actions['addStage'] = (state, { asset, type, position }, newId) => {
  const found = pipeline(state, asset)
  if (found === undefined) {
    return refuse(NO_PICTURE)
  }
  if (type === PIPELINE_TYPE) {
    return refuse('Pipeline is not a stage type.')
  }
  const stageType = state.stageTypes.find((candidate) => candidate.componentType === type)
  if (!stageType?.offered) {
    return notStageType(type)
  }
  const missing = STANDARD_FIELDS.map(({ name }) => standardField(state, type, stageType.label, name)).find(
    (field) => 'problem' in field,
  )
  if (missing !== undefined) {
    return refuse(missing.problem)
  }
  const nameField = standardField(state, type, stageType.label, 'name') as { id: Id }
  const at = position ?? found.stages.length
  const problem = positionProblem(at, found.stages.length)
  if (problem !== undefined) {
    return refuse(problem)
  }
  const component = newId('component')
  return planOf({
    inputs: [
      storeInputs().addComponent({
        entity: found.view.entity,
        component: { id: component, type, fields: { [nameField.id]: uniqueName(stageType.label, found.stages) } },
      }),
      writeList(found, listedAt(found.list, found.stages, at, component)),
    ],
    made: { component },
  })
}

const removeStage: Actions['removeStage'] = (state, args) =>
  atStage(state, args, ({ found, component }) =>
    planOf({
      inputs: [
        writeList(
          found,
          found.list.filter((id) => id !== component.id),
        ),
        storeInputs().removeComponent({ component: component.id }),
      ],
    }),
  )

const moveStage: Actions['moveStage'] = (state, args) =>
  atStage(state, args, ({ found, view, component }) => {
    const others = found.stages.filter((stage) => stage !== view)
    const problem = positionProblem(args.position, others.length)
    if (problem !== undefined) {
      return refuse(problem)
    }
    const remaining = found.list.filter((id) => id !== component.id)
    return planOf({ inputs: [writeList(found, listedAt(remaining, others, args.position, component.id))] })
  })

const setStage: Actions['setStage'] = (state, args) =>
  atStage(state, args, ({ found, view, component }) => {
    const { enabled, name, settings = {} } = args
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
      if (name.trim() === '') {
        return refuse('The name of a stage is empty.')
      }
      if (name === RESULT_NAME) {
        return refuse(`The name ${RESULT_NAME} is the name of the result of the pipeline.`)
      }
      if (found.stages.some((stage) => stage !== view && stage.name === name)) {
        return refuse(`The pipeline has a stage with the name "${name}".`)
      }
      write(stageFieldId(state, view, 'name'), name)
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
  atRun(state, args, ({ component, name, status }) => {
    if (status === 'working') {
      return refuse(`The stage ${name} works.`)
    }
    const { values } = args
    return planOf({
      inputs: [{ type: SEND_INPUT, payload: { component, name: 'run', ...(values === undefined ? {} : { values }) } }],
    })
  })

const stopStage: Actions['stopStage'] = (state, args) =>
  atRun(state, args, ({ component }) => planOf({ inputs: [{ type: TASKS_STOP, payload: { component } }] }))

const keepOutput: Actions['keepOutput'] = (state, args) =>
  atStage(state, args, ({ view, component }) => {
    if (view.status === 'working') {
      return refuse(`The stage ${view.name} works.`)
    }
    if (!view.outOfDate) {
      return refuse(`The stage ${view.name} is not out of date.`)
    }
    if (view.output.length === 0) {
      return refuse(`The stage ${view.name} has no output.`)
    }
    const type = state.stageTypes.find(({ componentType }) => componentType === view.type) as StageType
    const value = componentMark(component, type)
    return planOf({
      inputs: [
        storeInputs().writeFields({
          writes: [
            {
              type: 'set-field',
              payload: { component: component.id, field: stageFieldId(state, view, 'made'), value },
            },
          ],
        }),
      ],
    })
  })

const selectOutput: Actions['selectOutput'] = (state, args) =>
  atStage(state, args, ({ view, component }) => {
    const output = stageFieldId(state, view, 'output')
    const runs = stageFieldId(state, view, 'runs')
    const named = new Set(args.pictures)
    const missing = args.pictures.find(
      (picture) => !view.runs.some(({ image, label }) => image === picture || label === picture),
    )
    if (missing !== undefined) {
      return refuse(`The stage ${view.name} has no picture "${missing}".`)
    }
    // `view.runs` has the items of the field `runs` in their order, each with its label.
    const isNamed = (index: number) => {
      const { image, label } = view.runs[index]
      return named.has(image) || (label !== undefined && named.has(label))
    }
    const items = itemsOf(component.fields[runs]).map((held, index) =>
      isNamed(index) ? { ...held, notes: { ...held.notes, picked: true } } : held,
    )
    return planOf({
      inputs: [
        storeInputs().writeFields({
          writes: [
            { type: 'set-field', payload: { component: component.id, field: runs, value: items } },
            {
              type: 'set-field',
              payload: { component: component.id, field: output, value: items.filter((_, index) => isNamed(index)) },
            },
          ],
        }),
      ],
    })
  })

const NOT_SETTLED = 'A stage works. Try again after the run.'

/**
 * The first picture of the `runs` of a stage that the name (a label or a hash) gives.
 */
const pictureOf = (view: StageView, name: string): { index: number; image: string; label: string } | undefined => {
  const index = view.runs.findIndex(({ image, label }) => image === name || label === name)
  return index < 0 ? undefined : { index, image: view.runs[index].image, label: view.runs[index].label ?? name }
}

const noPicture = (view: StageView, name: string) => refuse(`The stage ${view.name} has no picture "${name}".`)

const removePictures: Actions['removePictures'] = (state, args, kept) =>
  atStage(state, args, ({ view, component }) => {
    const runs = stageFieldId(state, view, 'runs')
    const outputs = new Set(view.output.map(({ image }) => image))
    const views = readPipelines(state)
    const removed = new Set<number>()
    for (const name of args.pictures) {
      const found = pictureOf(view, name)
      if (found === undefined) {
        return noPicture(view, name)
      }
      const { index, image, label } = found
      const holder = views.find(({ stages }) =>
        stages.some(({ references }) => references.some(({ items }) => items.some((held) => held.image === image))),
      )
      if (outputs.has(image)) {
        return refuse(`The picture ${label} is in the output.`)
      }
      if (holder !== undefined) {
        return refuse(`The picture ${label} is a reference of ${fileOfAsset(state.files, holder.asset)}.`)
      }
      if (args.force !== true) {
        if (view.runs[index].notes.picked === true) {
          return refuse(`The picture ${label} is picked. Give force to remove it.`)
        }
        if (kept.has(image)) {
          return refuse(`The picture ${label} is in an earlier state. Give force to remove it.`)
        }
      }
      removed.add(index)
    }
    const value = itemsOf(component.fields[runs]).filter((_, index) => !removed.has(index))
    return planOf({
      inputs:
        removed.size === 0 ?
          []
        : [
            storeInputs().writeFields({
              writes: [{ type: 'set-field', payload: { component: component.id, field: runs, value } }],
            }),
          ],
    })
  })

const collectGarbage: Actions['collectGarbage'] = (state, { pictures, entities }) => {
  const inputs: Input[] = []
  for (const asset of new Set(pictures.map((picture) => picture.asset))) {
    const found = pipeline(state, asset)
    if (found === undefined) {
      return refuse(NO_PICTURE)
    }
    if (!found.view.settled) {
      return refuse(NOT_SETTLED)
    }
    const writes: FieldWrite[] = releaseOf(state, asset).map((payload) => ({ type: 'set-field', payload }))
    for (const stage of new Set(pictures.filter((picture) => picture.asset === asset).map(({ stage }) => stage))) {
      const view = found.stages.find(({ component }) => component === stage)
      if (view === undefined) {
        return refuse(`The pipeline has no stage "${stage}".`)
      }
      const gone = new Set(
        pictures.filter((picture) => picture.asset === asset && picture.stage === stage).map(({ image }) => image),
      )
      const missing = pictures.find(
        (picture) => picture.asset === asset && picture.stage === stage && pictureOf(view, picture.image) === undefined,
      )
      if (missing !== undefined) {
        return noPicture(view, missing.label)
      }
      const field = stageFieldId(state, view, 'runs')
      const value = itemsOf(componentOf(state, stage).fields[field]).filter(({ image }) => !gone.has(image))
      writes.push({ type: 'set-field', payload: { component: stage, field, value } })
    }
    inputs.push(storeInputs().writeFields({ writes }))
  }
  return planOf({ inputs: [...inputs, ...entities.map((entity) => storeInputs().removeEntity(entity))] })
}

const promotePicture: Actions['promotePicture'] = (state, args, newId) =>
  atStage(state, args, ({ view }) => {
    const found = pictureOf(view, args.picture)
    if (found === undefined) {
      return noPicture(view, args.picture)
    }
    const name = args.name ?? view.runs[found.index].label
    const plan = newImageAsset(
      state,
      { source: 'file', file: found.image, ...(name === undefined ? {} : { name }) },
      newId,
    )
    return plan.ok ? { ...plan, copy: [], copyToProduct: [found.image] } : plan
  })

const nameProblem = (references: readonly ReferenceArg[]): string | undefined => {
  if (references.some(({ name }) => name.trim() === '' || name.length > REFERENCE_NAME_LIMIT)) {
    return `The name of a reference has 1 to ${REFERENCE_NAME_LIMIT} characters.`
  }
  const twice = references.find(({ name }, index) => references.findIndex((other) => other.name === name) !== index)
  return twice === undefined ? undefined : `The name "${twice.name}" is used two times.`
}

/**
 * The item of a reference to a picture that a stage of the pipeline holds.
 */
const fixedItem = ({ stages }: PipelineView, name: string, picture: string): ImageItem | string => {
  const held = stages.flatMap(({ runs }) => runs).find(({ image, label }) => image === picture || label === picture)
  return held === undefined ?
      `No stage of the pipeline has the picture "${picture}".`
    : { image: held.image, notes: { name, source: held.label ?? picture } }
}

/**
 * The item that follows the pipeline component of an asset, or with `stage` that stage of its pipeline. Its picture is
 * the first one of the output, or else the picture of an item of `old` that follows the same component.
 */
const followedItem = (
  state: PipelineState,
  at: { asset: Id; component: Id },
  { name, asset, stage }: ReferenceArg & { asset: Id },
  old: readonly ImageItem[],
): ImageItem | string => {
  const file = fileOfAsset(state.files, asset)
  if (asset === at.asset && stage === undefined) {
    return 'An asset cannot refer to its own result. Use a picture of this asset.'
  }
  if (imageOf(state, asset) === undefined) {
    return `"${asset}" is not an image asset.`
  }
  const view = readPipeline(state, asset)
  if (view === undefined) {
    return `The asset ${file} has no pipeline.`
  }
  const followed =
    stage === undefined ?
      view.result
    : (view.stages.find(({ component }) => component === stage) ??
      view.stages.find((candidate) => candidate.name === stage))
  if (followed === undefined) {
    return `The pipeline of ${file} has no stage "${stage}".`
  }
  const loop = referenceLoop(state, at.component, followed.component)
  if (loop !== undefined) {
    return loopProblem(state.files, loop)
  }
  const image = followed.output.at(0)?.image ?? old.find((item) => followsOf(item) === followed.component)?.image
  return image === undefined ?
      `The reference to ${file} has no picture yet.`
    : { image, notes: { name, follows: followed.component } }
}

/**
 * The item of the setting with the name `keep`, with the name `name`. It is not resolved again.
 */
const keptItem = (items: readonly ImageItem[], name: string, keep: string): ImageItem | string => {
  const held = items.find(({ notes }) => notes.name === keep)
  return held === undefined ? `The setting has no reference "${keep}".` : { ...held, notes: { ...held.notes, name } }
}

const setReferences: Actions['setReferences'] = (state, args) =>
  atStage(state, args, ({ found, view, component }) => {
    const type = state.stageTypes.find(({ componentType }) => componentType === view.type) as StageType
    const settings = referenceSettingsOf(component, type)
    const setting = args.setting === undefined ? settings.at(0) : settings.find((s) => s.setting === args.setting)
    if (setting === undefined) {
      const named = args.setting === undefined ? '' : ` "${args.setting}"`
      return refuse(`The stage type ${view.typeLabel} has no reference setting${named}.`)
    }
    const named = nameProblem(args.references)
    if (named !== undefined) {
      return refuse(named)
    }
    if (view.type === ASSET_TYPE) {
      if (args.references.length > 1) {
        return refuse(`The stage type ${view.typeLabel} takes one reference.`)
      }
      if (args.references.some(({ picture }) => picture !== undefined)) {
        return refuse(`The stage type ${view.typeLabel} takes no picture of this asset.`)
      }
    }
    const items: ImageItem[] = []
    const kept = new Set<string>()
    for (const reference of args.references) {
      const { name, asset, stage, picture, keep } = reference
      if ([asset, picture, keep].filter((value) => value !== undefined).length !== 1) {
        return refuse(`The reference "${name}" needs one of an asset, a picture, or keep.`)
      }
      if (asset === undefined && stage !== undefined) {
        return refuse(`The reference "${name}" has a stage and no asset.`)
      }
      if (keep !== undefined && kept.has(keep)) {
        return refuse(`The reference "${keep}" is kept two times.`)
      }
      const item =
        keep !== undefined ? keptItem(setting.items, name, keep)
        : asset === undefined ? fixedItem(found.view, name, picture as string)
        : followedItem(
            state,
            { asset: found.view.asset, component: component.id },
            { ...reference, asset },
            setting.items,
          )
      if (typeof item === 'string') {
        return refuse(item)
      }
      if (keep !== undefined) {
        kept.add(keep)
      }
      items.push(item)
    }
    return planOf({
      inputs: [
        storeInputs().writeFields({
          writes: [{ type: 'set-field', payload: { component: component.id, field: setting.field, value: items } }],
        }),
      ],
    })
  })

/**
 * The write that clears the hold of a restore that did not end, or none.
 */
const releaseOf = (state: PipelineState, asset: Id) => {
  const found = pipelineOf(state.product, state.workbench, asset)
  return found?.component.fields[PIPELINE_FIELDS.hold] === true ?
      [{ component: found.component.id, field: PIPELINE_FIELDS.hold, value: false }]
    : []
}

/**
 * The action with the input that clears a hold of its pipeline as its first input.
 */
const unheld =
  <Args extends { asset: Id }, Rest extends unknown[]>(
    action: (state: PipelineState, args: Args, ...rest: Rest) => Plan,
  ) =>
  (state: PipelineState, args: Args, ...rest: Rest): Plan => {
    const plan = action(state, args, ...rest)
    return plan.ok ?
        {
          ...plan,
          inputs: [...releaseOf(state, args.asset).map((payload) => storeInputs().setField(payload)), ...plan.inputs],
        }
      : plan
  }

/**
 * Each action gives a plan from the state, and sends nothing.
 */
export const actions: Actions = {
  newImageAsset,
  adopt,
  setResult: unheld(setResult),
  addStage: unheld(addStage),
  removeStage: unheld(removeStage),
  moveStage: unheld(moveStage),
  setStage: unheld(setStage),
  runStage: unheld(runStage),
  stopStage: unheld(stopStage),
  keepOutput: unheld(keepOutput),
  selectOutput: unheld(selectOutput),
  setReferences: unheld(setReferences),
  restoreState,
  removePictures: unheld(removePictures),
  collectGarbage,
  promotePicture,
}
