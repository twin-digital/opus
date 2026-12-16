import {
  meetsRequirement,
  type ComponentTypeDefinition,
  type FieldDefinition,
  type FieldRequirement,
  type Model,
} from '@thrashplay/wishem-core'
import {
  ALPHA_CHECK_FIELDS,
  ALPHA_CHECK_TYPE,
  ASSET_FIELDS,
  ASSET_TYPE,
  BODY_CHECK_FIELDS,
  BODY_CHECK_TYPE,
  FILE_FIELDS,
  FILE_TYPE,
  GENERATE_FIELDS,
  GENERATE_TYPE,
  JUDGE_FIELDS,
  JUDGE_TYPE,
  MARGIN_CHECK_FIELDS,
  MARGIN_CHECK_TYPE,
  PAIR_CHECK_FIELDS,
  PAIR_CHECK_TYPE,
  PALETTE_CHECK_FIELDS,
  PALETTE_CHECK_TYPE,
  PIPELINE_FIELDS,
  PIPELINE_TYPE,
  SERVICES_FIELDS,
  SERVICES_TYPE,
  SERIES_CHECK_FIELDS,
  SERIES_CHECK_TYPE,
  SET_JUDGE_FIELDS,
  SET_JUDGE_TYPE,
  SET_PALETTE_CHECK_FIELDS,
  SET_PALETTE_CHECK_TYPE,
  SIZE_CHECK_FIELDS,
  SIZE_CHECK_TYPE,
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

const checkDefinition = (
  id: string,
  label: string,
  ids: Readonly<Record<StandardName | 'result', string>> & Readonly<Record<string, string>>,
  settings: readonly (readonly [name: string, type: 'number' | 'boolean'])[],
): ComponentTypeDefinition => ({
  id,
  label,
  fields: [
    ...standardFields(ids),
    ...settings.map(([name, type]) => ({ id: ids[name], label: name, type })),
    { id: ids.result, label: 'result', type: 'string' },
  ],
})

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

const setCheckDefinition = (
  id: string,
  label: string,
  ids: Readonly<Record<StandardName | 'set' | 'result', string>> & Readonly<Record<string, string>>,
  settings: readonly string[],
): ComponentTypeDefinition => ({
  id,
  label,
  fields: [
    ...standardFields(ids),
    { id: ids.set, label: 'set', type: 'image-list' },
    ...settings.map((name) => ({ id: ids[name], label: name, type: 'number' as const })),
    { id: ids.result, label: 'result', type: 'string' },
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
  checkDefinition(SIZE_CHECK_TYPE, 'Size check', SIZE_CHECK_FIELDS, [
    ['width', 'number'],
    ['height', 'number'],
  ]),
  checkDefinition(ALPHA_CHECK_TYPE, 'Alpha check', ALPHA_CHECK_FIELDS, [['opaque', 'boolean']]),
  checkDefinition(PALETTE_CHECK_TYPE, 'Palette check', PALETTE_CHECK_FIELDS, [['colours', 'number']]),
  checkDefinition(MARGIN_CHECK_TYPE, 'Margin check', MARGIN_CHECK_FIELDS, [
    ['margin', 'number'],
    ['min', 'number'],
    ['max', 'number'],
  ]),
  checkDefinition(BODY_CHECK_TYPE, 'Body check', BODY_CHECK_FIELDS, [['share', 'number']]),
  judgeDefinition(JUDGE_TYPE, 'Judge', JUDGE_FIELDS),
  setJudgeDefinition(SET_JUDGE_TYPE, 'Set judge', SET_JUDGE_FIELDS),
  setCheckDefinition(SET_PALETTE_CHECK_TYPE, 'Set palette check', SET_PALETTE_CHECK_FIELDS, ['colours']),
  setCheckDefinition(PAIR_CHECK_TYPE, 'Pair check', PAIR_CHECK_FIELDS, ['differ']),
  setCheckDefinition(SERIES_CHECK_TYPE, 'Series check', SERIES_CHECK_FIELDS, [
    'keep2Min',
    'keep2Max',
    'keep3Min',
    'keep3Max',
  ]),
]

/**
 * The first image type of the definitions of the product, or no value.
 */
export const imageType = (product: Model): ComponentTypeDefinition | undefined =>
  product.definitions.find((definition) => meetsRequirement(definition, IMAGE_REQUIRES).ok)
