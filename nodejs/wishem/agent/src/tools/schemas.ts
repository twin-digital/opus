import { FIELD_TYPES } from '@thrashplay/wishem-core'
import type { FieldType } from '@thrashplay/wishem-core'
import { STORED_WISH_LIMIT } from '@thrashplay/wishem-scripts'
import { z } from 'zod'
import { ANSWER_LIMITS } from '../wishes/answer.js'

export const guideSchema = z.object({
  topic: z.string().optional().describe('The name of a topic. Leave it out to get the list of topics.'),
})

export type GuideArgs = z.infer<typeof guideSchema>

export const targetSchema = z
  .enum(['workbench', 'product'])
  .describe('The part to use: "workbench" is the workbench, "product" is the product of the designer.')

export const querySchema = z.object({
  target: targetSchema,
  componentType: z.string().optional().describe('The ID of a component type. Limits the result to that type.'),
})

export type QueryArgs = z.infer<typeof querySchema>

export const readScriptSchema = z.object({
  target: targetSchema,
  name: z.string().describe('The name of a script, for example "Color".'),
})

export type ReadScriptArgs = z.infer<typeof readScriptSchema>

export const readViewSchema = z.object({
  target: targetSchema,
  name: z.string().describe('The name of a view, for example "AppBar".'),
})

export type ReadViewArgs = z.infer<typeof readViewSchema>

const sidecarSchema = z
  .object({
    componentType: z.string().describe('The ID of the component type of the code.'),
    props: z
      .record(z.string(), z.string())
      .optional()
      .describe('The map from prop names to field IDs. Leave it out to use the labels of the fields.'),
  })
  .describe('The sidecar of the code. Leave it out to use the sidecar file of the name.')

const scriptSidecarSchema = sidecarSchema.extend({
  secrets: z
    .array(z.string())
    .optional()
    .describe(
      'The names of the secrets that the script needs. Leave it out to keep the secrets of the sidecar file. Use [] to remove them. A name is never a value.',
    ),
  stage: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      'Only for the script of a stage type: the key stage of the sidecar, as addStageType gives it. Leave it out to keep the key of the sidecar file.',
    ),
})

const checkShape = {
  target: targetSchema,
  code: z.string().describe('The full text of the code to check.'),
  sidecar: sidecarSchema.optional(),
}

export const checkScriptSchema = z.object({
  ...checkShape,
  sidecar: scriptSidecarSchema.optional(),
  name: z.string().describe('The name of a script, for example "Color".'),
})

export type CheckScriptArgs = z.infer<typeof checkScriptSchema>

export const checkViewSchema = z.object({
  ...checkShape,
  name: z.string().describe('The name of a view, for example "AppBar".'),
})

export type CheckViewArgs = z.infer<typeof checkViewSchema>

export const writeScriptSchema = checkScriptSchema.extend({
  wish: z
    .string()
    .min(1)
    .max(STORED_WISH_LIMIT)
    .optional()
    .describe(
      'The stored wish of the component type of the script: what the script does after this write. Needed for a new script. Only in a wish from the wish box.',
    ),
})

export type WriteScriptArgs = z.infer<typeof writeScriptSchema>

export const writeViewSchema = checkViewSchema

export type WriteViewArgs = z.infer<typeof writeViewSchema>

export const editsSchema = z
  .array(
    z.object({
      old: z
        .string()
        .min(1)
        .describe('The exact text to replace. It must occur one time in the code, after the edits before it.'),
      new: z.string().describe('The text in place of old.'),
    }),
  )
  .min(1)
  .max(50)
  .describe('The changes, applied in order.')

export const editScriptSchema = writeScriptSchema.omit({ code: true }).extend({ edits: editsSchema })

export type EditScriptArgs = z.infer<typeof editScriptSchema>

export const editViewSchema = writeViewSchema.omit({ code: true }).extend({ edits: editsSchema })

export type EditViewArgs = z.infer<typeof editViewSchema>

export const removeScriptSchema = z.object({
  target: targetSchema,
  name: z.string().describe('The name of a script or a view, for example "Count".'),
})

export const removeViewSchema = removeScriptSchema

export type RemoveCodeArgs = z.infer<typeof removeScriptSchema>

export const readInputMapSchema = z.object({
  target: targetSchema,
  name: z.string().describe('The name of an input map, for example "Runner".'),
})

export type ReadInputMapArgs = z.infer<typeof readInputMapSchema>

export const checkInputMapSchema = readInputMapSchema.extend({
  // The check gives the problems of the content with their paths.
  inputMap: z
    .record(z.string(), z.unknown())
    .describe('The content of the input map: componentType, event, and actions. See the guide topic "sidecars".'),
})

export type CheckInputMapArgs = z.infer<typeof checkInputMapSchema>

export const writeInputMapSchema = checkInputMapSchema

export type WriteInputMapArgs = z.infer<typeof writeInputMapSchema>

const idSchema = (what: string) => z.string().describe(`The ID of ${what}.`)

const imageItemSchema = z
  .object({
    image: z.string().describe('The content hash of the image: "sha256-" and 64 hexadecimal digits in lowercase.'),
    candidate: z.string().optional().describe('Optional. The ID of the asset of the same model that made the image.'),
    notes: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .describe('Required. Notes of the item: each value is text, a number, or true or false. Use {} for no note.'),
  })
  .strict()

const valueSchema = z
  .union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.array(imageItemSchema)])
  .describe(
    'A field value: text, a number, true or false, a list of entity IDs, asset IDs, or component IDs, or for an "image-list" field a list of items { image, candidate?, notes }.',
  )

const fieldValuesSchema = z
  .record(z.string(), valueSchema)
  .describe('The values of the fields. The keys are field IDs.')

const indexSchema = z.number().int().min(0).optional().describe('The position. Leave it out to use the end.')

export const requirementSchema = z.object({
  name: z.string().describe('A prop name. It matches the label of a field of the target exactly.'),
  type: z.enum(FIELD_TYPES as [FieldType, ...FieldType[]]).describe('The type of that field.'),
  accept: z
    .string()
    .optional()
    .describe('Only for the type "bytes": one media type, for example "image/*". The field must accept it.'),
})

const newFieldShape = {
  label: z.string().describe('The label of the field.'),
  type: z.enum(FIELD_TYPES as [FieldType, ...FieldType[]]).describe('The type of the field.'),
  accept: z
    .array(z.string())
    .optional()
    .describe('Only for the type "bytes": the media types that the field accepts, for example ["image/*"].'),
  smooth: z
    .boolean()
    .optional()
    .describe(
      'Only for the type "number": true makes a renderer draw the value between two ticks, one tick late. Use it for a position or another value that moves at each tick. Leave it out for a value that jumps.',
    ),
  requires: z
    .union([z.string(), z.array(requirementSchema)])
    .optional()
    .describe(
      'For the type "asset" and the type "asset-list": the ID of a component type that each asset must have. For the type "component" and the type "component-list": a list of the fields that each target component must have, for example [{ "name": "image", "type": "bytes", "accept": "image/*" }].',
    ),
}

const newFieldSchema = z.object(newFieldShape)

export type NewFieldArgs = z.infer<typeof newFieldSchema>

export const addComponentTypeSchema = z.object({
  target: targetSchema,
  label: z.string().describe('The label of the component type.'),
  fields: z.array(newFieldSchema).optional().describe('The fields of the component type, in their order.'),
  index: indexSchema,
})

export type AddComponentTypeArgs = z.infer<typeof addComponentTypeSchema>

export const addStageTypeSchema = z.object({
  label: z.string().min(1).max(64).describe('The label of the stage type, for example "Flip".'),
  cost: z.number().min(0).optional().describe('The price of one run in US dollars, for the run button.'),
  each: z.boolean().optional().describe('true: the stage works on each picture alone (a repair or a filter).'),
  settings: z
    .array(newFieldSchema)
    .max(32)
    .default([])
    .describe('The settings of the stage type: each field besides the standard fields of a stage.'),
})

export type AddStageTypeArgs = z.infer<typeof addStageTypeSchema>

export const deriveStageTypeSchema = z.object({
  from: z.string().describe('The label of a stage type that comes with Wishem.'),
  label: z.string().min(1).max(64).describe('The label of the new stage type, for example "My file".'),
})

export type DeriveStageTypeArgs = z.infer<typeof deriveStageTypeSchema>

export const removeComponentTypeSchema = z.object({
  target: targetSchema,
  componentType: idSchema('the component type'),
})

export type RemoveComponentTypeArgs = z.infer<typeof removeComponentTypeSchema>

export const addFieldSchema = z.object({
  target: targetSchema,
  componentType: idSchema('the component type'),
  index: indexSchema,
  ...newFieldShape,
})

export type AddFieldArgs = z.infer<typeof addFieldSchema>

export const removeFieldSchema = z.object({
  target: targetSchema,
  componentType: idSchema('the component type'),
  field: idSchema('the field'),
})

export type RemoveFieldArgs = z.infer<typeof removeFieldSchema>

const newComponentShape = {
  type: idSchema('the component type'),
  fields: fieldValuesSchema.optional(),
  enabled: z.boolean().optional().describe('Default: true.'),
}

export const addEntitySchema = z.object({
  target: targetSchema,
  components: z.array(z.object(newComponentShape)).optional().describe('The components, in their order.'),
  enabled: z.boolean().optional().describe('Default: true.'),
  index: indexSchema,
})

export type AddEntityArgs = z.infer<typeof addEntitySchema>

export const addAssetSchema = z.object({
  target: targetSchema,
  components: z.array(z.object(newComponentShape)).optional().describe('The components, in their order.'),
  enabled: z.boolean().optional().describe('Default: true.'),
  index: indexSchema,
})

export type AddAssetArgs = z.infer<typeof addAssetSchema>

export const setAssetNameSchema = z.object({
  target: targetSchema,
  asset: idSchema('the asset'),
  name: z.string().describe('The name of the asset. An empty name clears the name.'),
})

export type SetAssetNameArgs = z.infer<typeof setAssetNameSchema>

export const removeAssetSchema = z.object({
  target: targetSchema,
  asset: idSchema('the asset'),
  clear: z.boolean().optional().describe('true: clear each use of the asset, then remove it. Default: false.'),
})

export type RemoveAssetArgs = z.infer<typeof removeAssetSchema>

export const removeEntitySchema = z.object({ target: targetSchema, entity: idSchema('the entity') })

export type RemoveEntityArgs = z.infer<typeof removeEntitySchema>

export const duplicateEntitySchema = z.object({ target: targetSchema, entity: idSchema('the entity') })

export type DuplicateEntityArgs = z.infer<typeof duplicateEntitySchema>

export const addComponentSchema = z.object({
  target: targetSchema,
  entity: idSchema('the entity').optional().describe('The ID of the entity. Give this or asset, not both.'),
  asset: idSchema('the asset').optional().describe('The ID of the asset. Give this or entity, not both.'),
  index: indexSchema,
  ...newComponentShape,
})

export type AddComponentArgs = z.infer<typeof addComponentSchema>

export const removeComponentSchema = z.object({ target: targetSchema, component: idSchema('the component') })

export type RemoveComponentArgs = z.infer<typeof removeComponentSchema>

export const setFieldSchema = z.object({
  target: targetSchema,
  component: idSchema('the component'),
  field: idSchema('the field'),
  value: valueSchema,
})

export type SetFieldArgs = z.infer<typeof setFieldSchema>

export const clearFieldSchema = z.object({
  target: targetSchema,
  component: idSchema('the component'),
  field: idSchema('the field'),
})

export type ClearFieldArgs = z.infer<typeof clearFieldSchema>

export const setEnabledSchema = z.object({
  target: targetSchema,
  id: z
    .string()
    .regex(/^[eac]_/, 'The ID must start with "e_" (an entity), "a_" (an asset), or "c_" (a component).')
    .describe('The ID of an entity ("e_"), of an asset ("a_"), or of a component ("c_").'),
  enabled: z.boolean(),
})

export type SetEnabledArgs = z.infer<typeof setEnabledSchema>

export const setEntityNameSchema = z.object({
  target: targetSchema,
  entity: idSchema('the entity'),
  name: z.string().describe('The name of the entity. An empty name clears the name.'),
})

export type SetEntityNameArgs = z.infer<typeof setEntityNameSchema>

const pixelsSchema = z
  .object({
    palette: z
      .record(z.string(), z.string())
      .describe(
        'The colors. Each key is one character. Each value is "#rgb", "#rgba", "#rrggbb", "#rrggbbaa", or "transparent". At most 64 keys.',
      ),
    rows: z
      .array(z.string().max(256))
      .max(128)
      .describe(
        'The rows of the image from the top. Each character is a key of the palette. 1 to 128 rows of equal length.',
      ),
    scale: z
      .number()
      .optional()
      .describe('How many times each pixel repeats on each side: an integer from 1 to 16. Default: 1.'),
  })
  .describe('An image from a grid of pixels. It gives a PNG. Use it for a sprite.')

export const putImageSchema = z.object({
  target: targetSchema,
  name: z
    .string()
    .optional()
    .describe('The name of the asset file of the first asset that uses the image, for example "iron-ring".'),
  pixels: pixelsSchema.optional(),
  svg: z
    .string()
    .max(262144)
    .optional()
    .describe('An image as SVG text, up to 262144 bytes. Only a React view draws it. Give this or pixels, not both.'),
})

export type PutImageArgs = z.infer<typeof putImageSchema>

const packageNameSchema = z.string().describe('The name of an npm package, for example "simplex-noise".')

const packageSideSchema = z
  .string()
  .describe('The side of the package: "product" for the scripts of the game, "workbench" for the workbench.')

export const addPackageSchema = z.object({
  name: packageNameSchema,
  range: z.string().describe('The version range that goes into package.json, for example "^4.0.0".'),
  side: packageSideSchema,
})

export type AddPackageArgs = z.infer<typeof addPackageSchema>

export const removePackageSchema = z.object({
  name: packageNameSchema,
  side: packageSideSchema,
})

export type RemovePackageArgs = z.infer<typeof removePackageSchema>

const STEP_FORMS =
  'A step is exactly one of { "set": { component, field, value } }, { "send": { component, name, values? } }, or { "advance": { ticks } } with an integer ticks from 1 to 1000.'

const stepOptions = [
  z.strictObject({
    set: z
      .object({ component: idSchema('the component'), field: idSchema('the field'), value: valueSchema })
      .describe('Sets the value of a field.'),
  }),
  z.strictObject({
    send: z
      .object({
        component: idSchema('the component'),
        name: z.string().describe('The name of a custom event.'),
        // The update subsystem checks the values.
        values: z
          .unknown()
          .optional()
          .describe('The values of the event: an object of numbers, texts, and booleans. The handler reads them.'),
      })
      .describe('Sends a custom event to the script of a component.'),
  }),
  z.strictObject({
    advance: z
      .object({ ticks: z.number().int().min(1).max(1000).describe('The number of ticks: 1 to 1000.') })
      .describe('Advances the time.'),
  }),
] as const

const stepSchema = z.union(stepOptions, { error: STEP_FORMS })

export const playTestSchema = z.object({
  steps: z.array(stepSchema).max(200).describe('The steps, in their order. At most 200, with at most 10000 ticks.'),
  read: z
    .array(idSchema('a component'))
    .max(20)
    .describe('The IDs of the components of entities whose values the result gives. At most 20.'),
})

export type PlayTestArgs = z.infer<typeof playTestSchema>

const keptNameSchema = z
  .string()
  .describe(
    'The name of a kept play-test: 1 to 64 characters of a-z, 0-9, and single hyphens, for example "count-adds-three".',
  )

export const keepPlayTestSchema = z.object({
  name: keptNameSchema,
  rule: z.string().min(1).max(500).describe('The rule that the play-test checks, in one sentence.'),
  steps: z
    .array(stepSchema)
    .min(1)
    .max(200)
    .describe('The steps, as in playTest. At most 200, with at most 10000 ticks.'),
  expect: z
    .array(
      z.strictObject({
        step: z.number().int().describe('The number (from 1) of an advance step.'),
        component: idSchema('the component'),
        field: idSchema('the field'),
        value: valueSchema.describe('The value that the field has after the step.'),
      }),
    )
    .min(1)
    .max(50)
    .describe('The expected values. 1 to 50 items.'),
})

export type KeepPlayTestArgs = z.infer<typeof keepPlayTestSchema>

export const removePlayTestSchema = z.object({ name: keptNameSchema })
export const readPlayTestSchema = z.object({ name: keptNameSchema })
export const listPlayTestsSchema = z.object({})
export const runPlayTestsSchema = z.object({
  names: z.array(keptNameSchema).optional().describe('The names of the kept play-tests to run. Default: each one.'),
})
export type RunPlayTestsArgs = z.infer<typeof runPlayTestsSchema>

export type PlayTestNameArgs = z.infer<typeof removePlayTestSchema>

export const readGameSchema = z.object({
  read: z
    .array(idSchema('a component'))
    .max(20)
    .describe('The IDs of the components of entities whose values the result gives. At most 20.'),
})

export type ReadGameArgs = z.infer<typeof readGameSchema>

export const listProjectFilesSchema = z.object({
  folder: z
    .string()
    .optional()
    .describe(
      'A folder of the project, relative to the project folder, for example "art". Default: the project folder.',
    ),
})

export type ListProjectFilesArgs = z.infer<typeof listProjectFilesSchema>

export const readProjectFileSchema = z.object({
  path: z
    .string()
    .describe('A text file of the project, relative to the project folder, for example "asset-slots.json".'),
})

export type ReadProjectFileArgs = z.infer<typeof readProjectFileSchema>

export const replySchema = z.object({
  text: z
    .string()
    .min(1)
    .max(ANSWER_LIMITS.text)
    .describe('The reply to the designer, in the words of the product. 1 to 4000 characters.'),
  changes: z
    .array(
      z.object({
        target: targetSchema,
        text: z
          .string()
          .min(1)
          .max(ANSWER_LIMITS.changeText)
          .describe('What this change did, in one sentence. 1 to 500 characters.'),
      }),
    )
    .max(ANSWER_LIMITS.changes)
    .describe(
      'Each change of the wish with its target. Give at least one change for each target that the wish changed. At most 50.',
    ),
  assumptions: z
    .array(z.string().min(1).max(ANSWER_LIMITS.assumptionText))
    .max(ANSWER_LIMITS.assumptions)
    .describe('Each assumption that you made. At most 20, each 1 to 500 characters.'),
})

export type ReplyArgs = z.infer<typeof replySchema>

const assetSchema = z.string().describe('The ID of an image asset of the product.')
const stageSchema = z.string().describe('The name or the component ID of a stage.')

export const readPipelineSchema = z.object({
  asset: assetSchema
    .optional()
    .describe('The ID of an image asset. Leave it out to get one line for each image asset.'),
  wait: z.boolean().optional().describe('With asset: true waits until the pipeline is settled.'),
  timeout: z.number().min(1).max(900).optional().describe('With wait: the longest wait in seconds. Default 60.'),
})

export type ReadPipelineArgs = z.infer<typeof readPipelineSchema>

export const addImageAssetSchema = z.object({
  source: z.enum(['empty', 'file']).describe('empty: no picture yet. file: the picture of the argument file.'),
  file: z.string().optional().describe('Only with source "file": the hash of a picture, for example from putImage.'),
  name: z.string().optional().describe('The name of the asset.'),
  width: z.number().optional().describe('The width in pixels, from 1 to 1024.'),
  height: z.number().optional().describe('The height in pixels. Give width and height together.'),
})

export type AddImageAssetArgs = z.infer<typeof addImageAssetSchema>

export const addStageSchema = z.object({
  asset: assetSchema,
  type: z.string().describe('The label or the ID of a stage type, for example "Flip".'),
  position: z.number().int().optional().describe('The position, from 0. Leave it out to add at the end.'),
})

export type AddStageArgs = z.infer<typeof addStageSchema>

export const stageArgsSchema = z.object({ asset: assetSchema, stage: stageSchema })

export type StageArgs = z.infer<typeof stageArgsSchema>

export const stopStageSchema = z.object({
  asset: assetSchema,
  stage: stageSchema.optional().describe('The name or the component ID of a stage. Leave it out for the result.'),
})

export type StopStageArgs = z.infer<typeof stopStageSchema>

export const moveStageSchema = stageArgsSchema.extend({
  position: z.number().int().describe('The new position, from 0.'),
})

export type MoveStageArgs = z.infer<typeof moveStageSchema>

export const setStageSchema = stageArgsSchema.extend({
  enabled: z.boolean().optional().describe('false: the pipeline does not use the stage.'),
  name: z.string().optional().describe('The new name of the stage.'),
  settings: z
    .record(z.string(), z.union([valueSchema, z.null()]))
    .optional()
    .describe('The name of a setting to its value. null clears the setting.'),
})

export type SetStageArgs = z.infer<typeof setStageSchema>

const eventValuesSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))

export const runStageSchema = stopStageSchema.extend({
  values: eventValuesSchema.optional().describe('The values of the event run.'),
  wait: z.boolean().optional().describe('Default true: wait until the pipeline is settled or a task failed.'),
})

export type RunStageArgs = z.infer<typeof runStageSchema>

export const selectOutputSchema = stageArgsSchema.extend({
  pictures: z.array(z.string()).describe('The labels or the hashes of pictures of the runs of the stage.'),
})

export type SelectOutputArgs = z.infer<typeof selectOutputSchema>

const referenceSchema = z
  .object({
    name: z.string().describe('The name of the reference, 1 to 32 characters, one time in the list.'),
    asset: z
      .string()
      .optional()
      .describe(
        'The ID of an image asset: the item follows the result of its pipeline. Give one of asset, picture, or keep.',
      ),
    stage: z.string().optional().describe('With asset: the name or the ID of a stage of its pipeline to follow.'),
    picture: z.string().optional().describe('The label or the hash of a picture of this pipeline, which stays fixed.'),
    keep: z
      .string()
      .optional()
      .describe('The name of a reference of the setting now. The reference stays as it is, with this name.'),
  })
  .strict()

export const setReferencesSchema = stageArgsSchema.extend({
  setting: z.string().optional().describe('The reference setting. Default: the first one of the stage type.'),
  references: z.array(referenceSchema).describe('The whole list: it replaces the references of the setting.'),
})

export type SetReferencesArgs = z.infer<typeof setReferencesSchema>

export const setResultSchema = z.object({
  asset: assetSchema,
  width: z.number().nullable().optional().describe('The width in pixels, from 1 to 1024. null clears it.'),
  height: z
    .number()
    .nullable()
    .optional()
    .describe('The height in pixels. Give width and height together. null clears it.'),
  blank: z
    .string()
    .nullable()
    .optional()
    .describe('The color of the picture of a pipeline with no input, as #rrggbb. null clears it.'),
  pick: z
    .string()
    .nullable()
    .optional()
    .describe('The label or the hash of the input picture that the pipeline gives. null clears it.'),
})

export type SetResultArgs = z.infer<typeof setResultSchema>

export const listPipelineStatesSchema = z.object({ asset: assetSchema })

export type ListPipelineStatesArgs = z.infer<typeof listPipelineStatesSchema>

export const restorePipelineStateSchema = z.object({
  asset: assetSchema,
  state: z.string().describe('The key of a state that listPipelineStates gave.'),
})

export type RestorePipelineStateArgs = z.infer<typeof restorePipelineStateSchema>

export const removePicturesSchema = stageArgsSchema.extend({
  pictures: z.array(z.string()).describe('The labels or the hashes of pictures of the runs of the stage.'),
  force: z
    .boolean()
    .optional()
    .describe('true: also remove a picked picture and a picture of an earlier state. Never removes an output picture.'),
})

export type RemovePicturesArgs = z.infer<typeof removePicturesSchema>

export const collectGarbageSchema = z.object({
  asset: assetSchema.optional().describe('Leave it out for each image asset.'),
  confirm: z
    .boolean()
    .optional()
    .describe('true: remove the pictures. Leave it out for the count and the labels, with no change.'),
})

export type CollectGarbageArgs = z.infer<typeof collectGarbageSchema>

export const promotePictureSchema = stageArgsSchema.extend({
  picture: z.string().describe('The label or the hash of a picture of the runs of the stage.'),
  name: z.string().optional().describe('The name of the new asset. Default: the label of the picture.'),
})

export type PromotePictureArgs = z.infer<typeof promotePictureSchema>
