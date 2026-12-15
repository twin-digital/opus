import {
  newPropMap,
  PRODUCT_ASSET_FILES_ID,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import { builtInDefinitions, FILE_TYPE, PIPELINE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { fakeStagePort, type FakeStage } from './stage.js'

export const FLIP = 'ct_flip'
export const IMAGE = 'ct_image'
export const HERO = 'a_11111111-2222-4333-8444-555555555555'
export const SHIP = 'a_66666666-7777-4888-8999-aaaaaaaaaaaa'
export const HERO_HASH = `sha256-${'1'.repeat(64)}`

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

export const flipDefinition: ComponentTypeDefinition = {
  id: FLIP,
  label: 'Flip',
  fields: [
    ...standard.map(([name, type]) => ({ id: `fld_flip_${name}`, label: name, type })),
    { id: 'fld_flip_axis', label: 'axis', type: 'string' },
  ],
}

const imageDefinition: ComponentTypeDefinition = {
  id: IMAGE,
  label: 'Image',
  fields: [
    { id: 'fld_name', label: 'Name', type: 'string' },
    { id: 'fld_bytes', label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: 'fld_width', label: 'width', type: 'number' },
    { id: 'fld_height', label: 'height', type: 'number' },
  ],
}

const image = (asset: Id, name: string, fields: Record<string, FieldValue> = {}) => ({
  id: asset,
  enabled: true,
  components: [{ id: `c_image_${name}`, type: IMAGE, enabled: true, fields: { fld_name: name, ...fields } }],
})

export const assets = {
  hero: image(HERO, 'hero', { fld_bytes: HERO_HASH }),
  ship: image(SHIP, 'ship'),
  /**
   * An asset with no image component.
   */
  note: { id: 'a_note', enabled: true, components: [] },
}

export const productModel = (...list: Model['assets'][number][]): Model => ({
  definitions: [imageDefinition],
  entities: [],
  assets: list,
})

const byLabel = (type: Id, values: Readonly<Record<string, FieldValue>>) => {
  const definition = [...builtInDefinitions, flipDefinition].find(({ id }) => id === type) as ComponentTypeDefinition
  return Object.fromEntries(
    Object.entries(values).map(([label, value]) => [
      definition.fields.find((field) => field.label === label)?.id as string,
      value,
    ]),
  )
}

export const stageId = (name: string, asset: 'hero' | 'ship' = 'hero') => `c_${asset}_${name}`

const pipelineEntity = (name: 'hero' | 'ship') => {
  const stages = [
    { id: stageId('file', name), type: FILE_TYPE, fields: { name: 'File' } },
    { id: stageId('flip', name), type: FLIP, fields: { name: 'Flip' } },
  ]
  return {
    id: `e_${name}`,
    enabled: true,
    components: [
      ...stages.map(({ id, type, fields }) => ({ id, type, enabled: true, fields: byLabel(type, fields) })),
      {
        id: `c_${name}_result`,
        type: PIPELINE_TYPE,
        enabled: true,
        fields: byLabel(PIPELINE_TYPE, {
          name: 'Result',
          target: `c_image_${name}`,
          stages: stages.map(({ id }) => id),
        }),
      },
    ],
  }
}

export const workbenchModel = (): Model => ({
  definitions: [...builtInDefinitions, flipDefinition],
  entities: [pipelineEntity('hero'), pipelineEntity('ship')],
  assets: [],
})

/**
 * The scripts of the stage type Flip. With `secrets`, a run of it costs money.
 */
export const flipCode = (secrets?: readonly string[]) => ({
  'scripts/Flip.script.json': JSON.stringify({
    componentType: FLIP,
    props: newPropMap(flipDefinition).props,
    stage: {},
    ...(secrets === undefined ? {} : { secrets }),
  }),
  'scripts/Flip.ts': 'export default {}\n',
})

export interface ImagePageParts {
  product?: Model
  store?: Model
  secrets?: readonly string[]
}

export const imageParts = ({
  product = productModel(assets.hero, assets.ship),
  store = workbenchModel(),
  secrets,
}: ImagePageParts = {}) => ({
  product,
  store,
  code: flipCode(secrets),
  tasks: {},
  [PRODUCT_ASSET_FILES_ID]: {},
})

export const imagePort = (parts?: ImagePageParts): FakeStage & { bytesUrl: (hash: string) => string } =>
  Object.assign(fakeStagePort(imageParts(parts)), { bytesUrl: (hash: string) => `/bytes/${hash}` })
