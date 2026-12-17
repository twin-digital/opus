import {
  meetsRequirement,
  type ComponentTypeDefinition,
  type FieldDefinition,
  type FieldRequirement,
  type Model,
} from '@thrashplay/wishem-core'
import {
  ASSET_FIELDS,
  ASSET_TYPE,
  FILE_FIELDS,
  FILE_TYPE,
  GENERATE_FIELDS,
  GENERATE_TYPE,
  JUDGE_FIELDS,
  JUDGE_TYPE,
  PIPELINE_FIELDS,
  PIPELINE_TYPE,
  SERVICES_FIELDS,
  SERVICES_TYPE,
  SET_JUDGE_FIELDS,
  SET_JUDGE_TYPE,
} from './ids.js'
import { STANDARD_FIELDS, type StandardName } from './stage-types.js'

/**
 * The fields of a component that holds the picture of an image asset.
 */
export const IMAGE_REQUIRES: readonly FieldRequirement[] = [
  { name: 'bytes', type: 'bytes', accept: 'image/*' },
  { name: 'width', type: 'number' },
  { name: 'height', type: 'number' },
]

const standardFields = (ids: Readonly<Record<StandardName, string>>): FieldDefinition[] =>
  STANDARD_FIELDS.map(({ name, type }) => ({ id: ids[name], label: name, type }))

const judgeDefinition = (
  id: string,
  label: string,
  ids: Readonly<Record<StandardName | 'samples' | 'model' | 'checkModel', string>>,
): ComponentTypeDefinition => ({
  id,
  label,
  fields: [
    ...standardFields(ids),
    { id: ids.samples, label: 'samples', type: 'number' },
    { id: ids.model, label: 'model', type: 'string' },
    { id: ids.checkModel, label: 'checkModel', type: 'string' },
  ],
})

const setJudgeDefinition = (
  id: string,
  label: string,
  ids: Readonly<Record<StandardName | 'set' | 'samples' | 'model' | 'checkModel', string>>,
): ComponentTypeDefinition => ({
  id,
  label,
  fields: [
    ...standardFields(ids),
    { id: ids.set, label: 'set', type: 'image-list' },
    { id: ids.samples, label: 'samples', type: 'number' },
    { id: ids.model, label: 'model', type: 'string' },
    { id: ids.checkModel, label: 'checkModel', type: 'string' },
  ],
})

/**
 * The definitions of the types of Wishem.
 */
export const builtInDefinitions: readonly ComponentTypeDefinition[] = [
  {
    id: FILE_TYPE,
    label: 'File',
    fields: [
      ...standardFields(FILE_FIELDS),
      { id: FILE_FIELDS.file, label: 'file', type: 'bytes', accept: ['image/*'] },
    ],
  },
  {
    id: ASSET_TYPE,
    label: 'Asset',
    fields: [...standardFields(ASSET_FIELDS), { id: ASSET_FIELDS.asset, label: 'asset', type: 'image-list' }],
  },
  {
    id: GENERATE_TYPE,
    label: 'Generate',
    fields: [
      ...standardFields(GENERATE_FIELDS),
      { id: GENERATE_FIELDS.prompt, label: 'prompt', type: 'string' },
      { id: GENERATE_FIELDS.width, label: 'width', type: 'number' },
      { id: GENERATE_FIELDS.height, label: 'height', type: 'number' },
      { id: GENERATE_FIELDS.count, label: 'count', type: 'number' },
      { id: GENERATE_FIELDS.references, label: 'references', type: 'image-list' },
      { id: GENERATE_FIELDS.transparent, label: 'transparent', type: 'boolean' },
      { id: GENERATE_FIELDS.service, label: 'service', type: 'string' },
    ],
  },
  {
    id: PIPELINE_TYPE,
    label: 'Pipeline',
    fields: [
      ...standardFields(PIPELINE_FIELDS),
      { id: PIPELINE_FIELDS.stages, label: 'stages', type: 'component-list', requires: [...STANDARD_FIELDS] },
      { id: PIPELINE_FIELDS.target, label: 'target', type: 'component', requires: [...IMAGE_REQUIRES] },
      { id: PIPELINE_FIELDS.width, label: 'width', type: 'number' },
      { id: PIPELINE_FIELDS.height, label: 'height', type: 'number' },
      { id: PIPELINE_FIELDS.blank, label: 'blank', type: 'string' },
      { id: PIPELINE_FIELDS.pick, label: 'pick', type: 'string' },
      { id: PIPELINE_FIELDS.pushed, label: 'pushed', type: 'string' },
      { id: PIPELINE_FIELDS.hold, label: 'hold', type: 'boolean' },
    ],
  },
  {
    id: SERVICES_TYPE,
    label: 'Services',
    fields: [{ id: SERVICES_FIELDS.image, label: 'image', type: 'string' }],
  },
  judgeDefinition(JUDGE_TYPE, 'Judge', JUDGE_FIELDS),
  setJudgeDefinition(SET_JUDGE_TYPE, 'Set judge', SET_JUDGE_FIELDS),
]

/**
 * The first image type of the definitions of the product, or no value.
 */
export const imageType = (product: Model): ComponentTypeDefinition | undefined =>
  product.definitions.find((definition) => meetsRequirement(definition, IMAGE_REQUIRES).ok)
