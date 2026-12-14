import type { Id, Model } from '@thrashplay/wishem-core'
import { STAGE_FIELDS, type StageSidecar } from '@thrashplay/wishem-scripts'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { submit } from './change.js'
import { toField } from './definitions.js'
import { newId } from './new-id.js'
import type { AddStageTypeArgs } from './schemas.js'
import type { Tool, ToolContext } from './types.js'

export interface AddStageTypeResult {
  readonly componentType: Id
  /**
   * The field IDs by label: the standard fields and the settings.
   */
  readonly fields: Readonly<Record<string, Id>>
  /**
   * The argument `sidecar` of `writeScript`.
   */
  readonly sidecar: { readonly componentType: Id; readonly stage: StageSidecar }
}

const RESULT_NAME = 'Result'

const labelRefusal = (context: ToolContext, label: string): string | undefined => {
  if (label === RESULT_NAME) {
    return `label: The name ${RESULT_NAME} is the name of the result of the pipeline.`
  }
  const { definitions } = context.port.read()[context.stores.workbench] as Model
  return definitions.some((definition) => definition.label === label) ?
      `label: The workbench has a component type with the label ${label}.`
    : undefined
}

/**
 * Adds a component type of the workbench with the standard fields of a stage, then the settings.
 */
export const addStageType: Tool<AddStageTypeArgs> = (context, { label, cost, each, settings }) => {
  const standard = settings.findIndex((setting) => (STAGE_FIELDS as readonly string[]).includes(setting.label))
  if (standard !== -1) {
    return Promise.resolve({
      ok: false,
      text: `settings.${String(standard)}.label: "${settings[standard].label}" is a standard field of a stage.`,
    })
  }
  const fields = [...STANDARD_FIELDS.map(({ name, type }) => ({ label: name, type })), ...settings].map(toField)
  const componentType = newId('ct')
  const result: AddStageTypeResult = {
    componentType,
    fields: Object.fromEntries(fields.map((field) => [field.label, field.id])),
    sidecar: {
      componentType,
      stage: { ...(each === undefined ? {} : { each }), ...(cost === undefined ? {} : { cost }) },
    },
  }
  return submit(
    context,
    'addStageType',
    'workbench',
    (inputs) => inputs.addComponentType({ componentType: { id: componentType, label, fields } }),
    { ...result },
    undefined,
    {
      verify: () => {
        const text = labelRefusal(context, label)
        return text === undefined ? undefined : { ok: false, text }
      },
    },
  )
}
