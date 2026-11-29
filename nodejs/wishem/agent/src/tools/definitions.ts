import type { FieldDefinition } from '@thrashplay/wishem-core'
import { submit } from './change.js'
import { FolderError, readTargetFolders } from './folders.js'
import { newId } from './new-id.js'
import type {
  AddComponentTypeArgs,
  AddFieldArgs,
  NewFieldArgs,
  RemoveComponentTypeArgs,
  RemoveFieldArgs,
} from './schemas.js'
import type { Target, Tool, ToolContext } from './types.js'

const toField = (field: NewFieldArgs): FieldDefinition => ({
  id: newId('fld'),
  label: field.label,
  type: field.type,
  ...(field.accept === undefined ? {} : { accept: field.accept }),
  ...(field.requires === undefined ? {} : { requires: field.requires }),
})

/** One line for each sidecar of the target that `describe` names. The input is already accepted. */
const sidecarWarnings = async (
  context: ToolContext,
  target: Target,
  describe: (
    kind: 'script' | 'view',
    entry: { name: string; componentType: string; props: Record<string, string> },
  ) => string | undefined,
): Promise<string[]> => {
  try {
    const { scripts, views } = await readTargetFolders(context.folders[target])
    return [
      ...scripts.map((entry) => describe('script', entry)),
      ...views.map((entry) => describe('view', entry)),
    ].filter((line): line is string => line !== undefined)
  } catch (error) {
    if (error instanceof FolderError) {
      return [`The scripts and views were not checked: ${error.message}`]
    }
    throw error
  }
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

export const removeComponentType: Tool<RemoveComponentTypeArgs> = (context, args) =>
  submit(
    context,
    'removeComponentType',
    args.target,
    (inputs) => inputs.removeComponentType({ componentType: args.componentType }),
    {},
    () =>
      sidecarWarnings(context, args.target, (kind, entry) =>
        entry.componentType === args.componentType ?
          `The ${kind} ${entry.name} names the removed component type.`
        : undefined,
      ),
  )

export const addField: Tool<AddFieldArgs> = (context, args) => {
  const field = toField(args)
  return submit(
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
  )
}

export const removeField: Tool<RemoveFieldArgs> = (context, args) =>
  submit(
    context,
    'removeField',
    args.target,
    (inputs) => inputs.removeField({ componentType: args.componentType, field: args.field }),
    {},
    () =>
      sidecarWarnings(context, args.target, (kind, entry) => {
        const prop = Object.entries(entry.props).find(([, field]) => field === args.field)?.[0]
        return prop === undefined ? undefined : `The ${kind} ${entry.name} maps the prop ${prop} to the removed field.`
      }),
  )
