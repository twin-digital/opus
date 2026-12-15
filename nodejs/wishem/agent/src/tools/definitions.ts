import { PRODUCT_ASSET_FILES_ID } from '@thrashplay/wishem-core'
import type { AssetFilesPart, CodePart, FieldDefinition, Id, Model } from '@thrashplay/wishem-core'
import { componentsOf, fileOfAsset, listOf, pipelineOf } from '@thrashplay/wishem-image-pipeline/read'
import { builtInTypeRefusal } from './built-in-types.js'
import { submit } from './change.js'
import { readCodeSidecars } from './code-state.js'
import { newId } from './new-id.js'
import type {
  AddComponentTypeArgs,
  AddFieldArgs,
  NewFieldArgs,
  RemoveComponentTypeArgs,
  RemoveFieldArgs,
} from './schemas.js'
import type { Target, Tool, ToolContext, ToolResult } from './types.js'

export const toField = (field: NewFieldArgs): FieldDefinition => ({
  id: newId('fld'),
  label: field.label,
  type: field.type,
  ...(field.accept === undefined ? {} : { accept: field.accept }),
  ...(field.smooth === undefined ? {} : { smooth: field.smooth }),
  ...(field.requires === undefined ? {} : { requires: field.requires }),
})

/**
 * Runs `change`, or refuses it for a type of Wishem in the workbench.
 */
const unlessBuiltIn = (
  target: Target,
  componentType: string,
  change: () => Promise<ToolResult>,
): Promise<ToolResult> => {
  const refused = target === 'workbench' ? builtInTypeRefusal('componentType', componentType) : undefined
  return refused === undefined ? change() : Promise.resolve({ ok: false, text: refused })
}

/**
 * One line for each sidecar of the target that `describe` names. The input is already accepted.
 */
const sidecarWarnings = (
  context: ToolContext,
  target: Target,
  describe: (
    kind: 'script' | 'view',
    entry: { name: string; componentType: string; props: Record<string, string> },
  ) => string | undefined,
): string[] => {
  const part = context.port.read()[context.codeParts[target]] as CodePart | undefined
  if (part === undefined) {
    return []
  }
  const { scripts, views, warnings } = readCodeSidecars(part)
  return [
    ...warnings,
    ...scripts.map((entry) => describe('script', entry)),
    ...views.map((entry) => describe('view', entry)),
  ].filter((line): line is string => line !== undefined)
}

export const addComponentType: Tool<AddComponentTypeArgs> = (context, args) => {
  const fields = (args.fields ?? []).map(toField)
  const componentType = { id: newId('ct'), label: args.label, fields }
  return submit(
    context,
    'addComponentType',
    args.target,
    (inputs) => inputs.addComponentType({ componentType, ...(args.index === undefined ? {} : { index: args.index }) }),
    { componentType: componentType.id, fields: fields.map((field) => field.id) },
  )
}

/**
 * The refusal of the removal of a type that a stage of a pipeline has, with the files of the assets of these pipelines.
 */
const usedStageRefusal = (context: ToolContext, componentType: Id): string | undefined => {
  const joined = context.port.read()
  const product = joined[context.stores.product] as Model | undefined
  const workbench = joined[context.stores.workbench] as Model
  const components = componentsOf(workbench)
  const files = (joined[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined) ?? {}
  const used = (product?.assets ?? []).flatMap(({ id }) => {
    const pipeline = product && pipelineOf(product, workbench, id)
    const hasType =
      pipeline && listOf(pipeline.component).some((stage) => components.get(stage)?.type === componentType)
    return hasType ? [fileOfAsset(files, id)] : []
  })
  const label = workbench.definitions.find(({ id }) => id === componentType)?.label ?? componentType
  return used.length === 0 ?
      undefined
    : `The stage type ${label} is used by the pipelines of: ${used.join(', ')}. Remove these stages first.`
}

export const removeComponentType: Tool<RemoveComponentTypeArgs> = (context, args) =>
  unlessBuiltIn(args.target, args.componentType, () =>
    submit(
      context,
      'removeComponentType',
      args.target,
      (inputs) => inputs.removeComponentType({ componentType: args.componentType }),
      {},
      () =>
        Promise.resolve(
          sidecarWarnings(context, args.target, (kind, entry) =>
            entry.componentType === args.componentType ?
              `The ${kind} ${entry.name} names the removed component type.`
            : undefined,
          ),
        ),
      {
        verify: () => {
          const text = args.target === 'workbench' ? usedStageRefusal(context, args.componentType) : undefined
          return text === undefined ? undefined : { ok: false, text }
        },
      },
    ),
  )

export const addField: Tool<AddFieldArgs> = (context, args) => {
  const field = toField(args)
  return unlessBuiltIn(args.target, args.componentType, () =>
    submit(
      context,
      'addField',
      args.target,
      (inputs) =>
        inputs.addField({
          componentType: args.componentType,
          field,
          ...(args.index === undefined ? {} : { index: args.index }),
        }),
      { field: field.id },
    ),
  )
}

export const removeField: Tool<RemoveFieldArgs> = (context, args) =>
  unlessBuiltIn(args.target, args.componentType, () =>
    submit(
      context,
      'removeField',
      args.target,
      (inputs) => inputs.removeField({ componentType: args.componentType, field: args.field }),
      {},
      () =>
        Promise.resolve(
          sidecarWarnings(context, args.target, (kind, entry) => {
            const prop = Object.entries(entry.props).find(([, field]) => field === args.field)?.[0]
            return prop === undefined ? undefined : (
                `The ${kind} ${entry.name} maps the prop ${prop} to the removed field.`
              )
          }),
        ),
    ),
  )
