import type { Component, FieldValue, Id, ImageItem } from '@thrashplay/wishem-core'
import {
  builtInDefinitions,
  FILE_TYPE,
  GENERATE_TYPE,
  PIPELINE_TYPE,
  readPipeline,
  type PipelineState,
  type PipelineView,
  type StageView,
} from '@thrashplay/wishem-image-pipeline'
import { stageTypesOfParts } from '../../../tools/use-pipeline.js'

export const SHIP_ASSET = 'a_ship'
export const HERO_ASSET = 'a_hero'
export const ROCK_ASSET = 'a_rock'
export const GENERATE_STAGE = 'c_generate'

/**
 * The hash of the picture of a digit.
 */
export type HashOf = (digit: number) => string

const testHash: HashOf = (digit) => `sha256-${String(digit).repeat(64)}`

const component = (id: Id, type: Id, values: Readonly<Record<string, FieldValue>>): Component => {
  const definition = builtInDefinitions.find((candidate) => candidate.id === type)
  return {
    id,
    type,
    enabled: true,
    fields: Object.fromEntries(
      Object.entries(values).map(([label, value]) => [
        definition?.fields.find((field) => field.label === label)?.id as Id,
        value,
      ]),
    ),
  }
}

const picture = (image: string, run: number, number: number) => ({ image, notes: { run, number } })

export const follows = (name: string, target: Id, image = testHash(1)): ImageItem => ({
  image,
  notes: { name, follows: target },
})

export const fixed = (name: string, source: string, image = testHash(2)): ImageItem => ({
  image,
  notes: { name, source },
})

export interface ReferenceStateOptions {
  /**
   * The items of the reference setting of the stage `Generate` of `ship`.
   */
  items?: readonly ImageItem[]
  /**
   * The values of the stage `Generate` of `ship`, by field label.
   */
  values?: Readonly<Record<string, FieldValue>>
  /**
   * The stage `Generate` of `hero` follows the result of `ship`.
   */
  loop?: boolean
  /**
   * The product has the asset `ship` only.
   */
  alone?: boolean
  /**
   * `hero` and `rock` have no pipeline run yet.
   */
  runs?: boolean
  /**
   * The pictures of the state, for the style guide.
   */
  hashOf?: HashOf
}

const pipelineEntity = (name: string, stage: Component, hashOf: HashOf) => ({
  id: `e_${name}`,
  enabled: true,
  components: [
    stage,
    component(`c_${name}_result`, PIPELINE_TYPE, {
      name: 'Result',
      target: `c_image_${name}`,
      stages: [stage.id],
      output: [picture(hashOf(3), 1, 1)],
    }),
  ],
})

const assetOf = (name: string, hashOf: HashOf) => ({
  id: `a_${name}`,
  enabled: true,
  components: [{ id: `c_image_${name}`, type: 'ct_image', enabled: true, fields: { fld_bytes: hashOf(name.length) } }],
})

/**
 * The product assets `ship` and `hero`: `ship` has a stage `Generate` with two pictures, and `hero` a stage `File`.
 */
export const referenceState = ({
  items = [],
  values = {},
  loop = false,
  alone = false,
  runs = true,
  hashOf = testHash,
}: ReferenceStateOptions = {}): PipelineState => {
  const names = alone ? ['ship'] : ['ship', 'hero']
  const generate = component(GENERATE_STAGE, GENERATE_TYPE, {
    name: 'Generate',
    references: items,
    ...(runs ? { runs: [picture(hashOf(4), 1, 1), picture(hashOf(5), 1, 2)], output: [picture(hashOf(4), 1, 1)] } : {}),
    ...values,
  })
  const heroStage =
    loop ?
      component('c_hero_generate', GENERATE_TYPE, {
        name: 'Generate',
        references: [follows('ship', 'c_ship_result')],
      })
    : component('c_hero_file', FILE_TYPE, { name: 'File' })
  return {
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
      assets: names.map((name) => assetOf(name, hashOf)),
    },
    workbench: {
      definitions: [...builtInDefinitions],
      entities: [
        pipelineEntity('ship', generate, hashOf),
        ...(alone ? [] : [pipelineEntity('hero', heroStage, hashOf)]),
      ],
      assets: [],
    },
    tasks: {},
    digest: 'd1',
    files: Object.fromEntries(names.map((name) => [`a_${name}`, [`assets/${name}.png`]])),
    stageTypes: stageTypesOfParts(undefined, [...builtInDefinitions]),
  }
}

export const shipPipeline = (state: PipelineState): PipelineView => readPipeline(state, SHIP_ASSET) as PipelineView

export const generateStage = (state: PipelineState): StageView => shipPipeline(state).stages[0]
