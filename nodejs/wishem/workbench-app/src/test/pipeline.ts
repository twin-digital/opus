import {
  newPropMap,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
} from '@thrashplay/wishem-core'
import {
  builtInDefinitions,
  FILE_TYPE,
  PIPELINE_TYPE,
  readPipeline,
  type PipelineState,
  type PipelineView,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'

export const ASSET = 'a_hero'
export const RESULT = 'c_result'
export const FLIP_TYPE = 'ct_flip'
export const BLUR_TYPE = 'ct_blur'
export const HIDDEN_TYPE = 'ct_hidden'

export const hashOf = (digit: number) => `sha256-${String(digit).repeat(64)}`

const standard = [
  ['name', 'string'],
  ['input', 'image-list'],
  ['output', 'image-list'],
  ['runs', 'image-list'],
  ['run', 'number'],
  ['made', 'string'],
  ['taken', 'image-list'],
  ['problem', 'string'],
  ['spent', 'number'],
] as const

const stageDefinition = (id: Id, label: string): ComponentTypeDefinition => ({
  id,
  label,
  fields: standard.map(([name, type]) => ({ id: `fld_${id}_${name}`, label: name, type })),
})

const definitions: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  // The order of the definitions is not the order of the labels.
  stageDefinition(FLIP_TYPE, 'Flip'),
  stageDefinition(BLUR_TYPE, 'Blur'),
  stageDefinition(HIDDEN_TYPE, 'Hidden'),
]

const stageType = (componentType: Id, builtIn: boolean, offered = true): StageType => {
  const definition = definitions.find(({ id }) => id === componentType) as ComponentTypeDefinition
  return {
    componentType,
    label: definition.label,
    builtIn,
    stage: {},
    props: newPropMap(definition).props,
    cost: false,
    code: `fnv1a64-${componentType}`,
    offered,
  }
}

export const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, true),
  stageType(PIPELINE_TYPE, true),
  stageType(BLUR_TYPE, false),
  stageType(FLIP_TYPE, false),
  stageType(HIDDEN_TYPE, false, false),
]

const fieldId = (type: Id, label: string): Id =>
  definitions.find(({ id }) => id === type)?.fields.find((field) => field.label === label)?.id as Id

/**
 * A component with values by field label.
 */
export const component = (
  id: Id,
  type: Id,
  values: Readonly<Record<string, FieldValue>>,
  enabled = true,
): Component => ({
  id,
  type,
  enabled,
  fields: Object.fromEntries(Object.entries(values).map(([label, value]) => [fieldId(type, label), value])),
})

export const stage = (id: Id, name: string, values: Readonly<Record<string, FieldValue>> = {}, enabled = true) =>
  component(id, FLIP_TYPE, { name, ...values }, enabled)

export const pictures = (...digits: number[]) =>
  digits.map((digit, index) => ({ image: hashOf(digit), notes: { run: 1, number: index + 1 } }))

export interface StateOptions {
  stages?: readonly Component[]
  result?: Readonly<Record<string, FieldValue>>
  tasks?: unknown
}

export const stateOf = ({ stages = [], result = {}, tasks = {} }: StateOptions = {}): PipelineState => ({
  product: {
    definitions: [
      {
        id: 'ct_image',
        label: 'Image',
        fields: [
          { id: 'fld_bytes', label: 'bytes', type: 'bytes', accept: ['image/*'] },
          { id: 'fld_width', label: 'width', type: 'number' },
          { id: 'fld_height', label: 'height', type: 'number' },
        ],
      },
    ],
    entities: [],
    assets: [{ id: ASSET, enabled: true, components: [component('c_image', 'ct_image', {})] }],
  },
  workbench: {
    definitions: [...definitions],
    entities: [
      {
        id: 'e_hero',
        enabled: true,
        components: [
          ...stages,
          component(RESULT, PIPELINE_TYPE, {
            name: 'Result',
            target: 'c_image',
            stages: stages.map(({ id }) => id),
            ...result,
          }),
        ],
      },
    ],
    assets: [],
  },
  tasks,
  digest: 'd1',
  files: {},
  stageTypes,
})

export const viewOfState = (state: PipelineState): PipelineView => readPipeline(state, ASSET) as PipelineView
