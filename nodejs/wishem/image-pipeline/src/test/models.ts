import {
  newPropMap,
  type Component,
  type ComponentTypeDefinition,
  type FieldType,
  type FieldValue,
  type Model,
} from '@thrashplay/wishem-core'
import type { StageSidecar } from '@thrashplay/wishem-scripts'
import { builtInDefinitions } from '../definitions.js'
import { FILE_TYPE, PIPELINE_TYPE } from '../ids.js'
import { componentMark } from '../mark.js'
import type { PipelineState } from '../read.js'
import { STANDARD_FIELDS, type StageType } from '../stage-types.js'

export const IMAGE_TYPE = 'ct_image'
export const SOUND_TYPE = 'ct_sound'
export const FLIP_TYPE = 'ct_flip'
export const GENERATE_TYPE = 'ct_generate'

const field = (type: string, label: string, fieldType: FieldType, accept?: string[]) => ({
  id: `fld_${type}_${label}`,
  label,
  type: fieldType,
  ...(accept === undefined ? {} : { accept }),
})

const stageDefinition = (id: string, label: string, settings: readonly string[]): ComponentTypeDefinition => ({
  id,
  label,
  fields: [
    ...STANDARD_FIELDS.map(({ name, type }) => field(id, name, type)),
    ...settings.map((name) => field(id, name, 'string')),
  ],
})

export const productDefinitions: readonly ComponentTypeDefinition[] = [
  {
    id: IMAGE_TYPE,
    label: 'Image',
    fields: [
      field(IMAGE_TYPE, 'bytes', 'bytes', ['image/*']),
      field(IMAGE_TYPE, 'width', 'number'),
      field(IMAGE_TYPE, 'height', 'number'),
    ],
  },
  { id: SOUND_TYPE, label: 'Sound', fields: [field(SOUND_TYPE, 'title', 'string')] },
]

export const workbenchDefinitions: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  stageDefinition(FLIP_TYPE, 'Flip', ['axis']),
  stageDefinition(GENERATE_TYPE, 'Generate', ['prompt']),
]

const stageType = (componentType: string, stage: StageSidecar, kind: Partial<StageType> = {}): StageType => {
  const definition = workbenchDefinitions.find(({ id }) => id === componentType) as ComponentTypeDefinition
  const code = `fnv1a64-${componentType}`
  const { props } = newPropMap(definition)
  return {
    componentType,
    label: definition.label,
    builtIn: false,
    stage,
    props,
    cost: false,
    code,
    offered: true,
    ...kind,
  }
}

export const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, {}, { builtIn: true }),
  stageType(PIPELINE_TYPE, { state: ['pushed'] }, { builtIn: true }),
  stageType(FLIP_TYPE, { each: true }),
  stageType(GENERATE_TYPE, {}, { cost: true }),
]

export const stageTypeOf = (componentType: string): StageType =>
  stageTypes.find((type) => type.componentType === componentType) as StageType

/**
 * The fields of a component from values by prop name.
 */
const fieldsOf = (componentType: string, values: Readonly<Record<string, FieldValue>>): Record<string, FieldValue> => {
  const { props } = stageTypeOf(componentType)
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [props[name], value]))
}

export const stageComponent = (
  componentType: string,
  id: string,
  values: Readonly<Record<string, FieldValue>> = {},
): Component => ({ id, type: componentType, enabled: true, fields: fieldsOf(componentType, values) })

/**
 * The component with the values by prop name.
 */
export const withValues = (component: Component, values: Readonly<Record<string, FieldValue>>): Component => ({
  ...component,
  fields: { ...component.fields, ...fieldsOf(component.type, values) },
})

/**
 * The component as its last successful run left it: not out of date.
 */
export const made = (component: Component): Component => {
  return withValues(component, { made: componentMark(component, stageTypeOf(component.type)) })
}

export const item = (image: string, run = 1, number = 1) => ({ image, notes: { run, number } })

/**
 * An image asset with the ID `name` and the image component `c_<name>`.
 */
export const imageAsset = (name: string, values: { bytes?: string; width?: number; height?: number } = {}) => ({
  id: name,
  enabled: true,
  components: [
    {
      id: `c_${name}`,
      type: IMAGE_TYPE,
      enabled: true,
      fields: Object.fromEntries(Object.entries(values).map(([label, value]) => [`fld_${IMAGE_TYPE}_${label}`, value])),
    },
  ],
})

export const pipelineEntity = (id: string, ...components: Component[]) => ({ id, enabled: true, components })

export const stateOf = (
  assets: Model['assets'],
  entities: Model['entities'],
  tasks: unknown = {},
  files: PipelineState['files'] = {},
): PipelineState => ({
  product: { definitions: [...productDefinitions], entities: [], assets },
  workbench: { definitions: [...workbenchDefinitions], entities, assets: [] },
  tasks,
  digest: 'd1',
  files,
  stageTypes,
})
