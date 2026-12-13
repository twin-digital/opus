import {
  meetsRequirement,
  type ComponentTypeDefinition,
  type FieldDefinition,
  type FieldRequirement,
  type Model,
} from '@thrashplay/wishem-core'
import { FILE_FIELDS, FILE_TYPE, RESULT_FIELDS, RESULT_TYPE } from './ids.js'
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

/**
 * The definitions of the stage types of Wishem.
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
    id: RESULT_TYPE,
    label: 'Result',
    fields: [
      ...standardFields(RESULT_FIELDS),
      { id: RESULT_FIELDS.target, label: 'target', type: 'component', requires: [...IMAGE_REQUIRES] },
      { id: RESULT_FIELDS.pick, label: 'pick', type: 'string' },
      { id: RESULT_FIELDS.pushed, label: 'pushed', type: 'string' },
      { id: RESULT_FIELDS.sized, label: 'sized', type: 'string' },
    ],
  },
]

/**
 * The first image type of the definitions of the product, or no value.
 */
export const imageType = (product: Model): ComponentTypeDefinition | undefined =>
  product.definitions.find((definition) => meetsRequirement(definition, IMAGE_REQUIRES).ok)
