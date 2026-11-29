import { validateModel } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { FolderError, readTargetFolders } from './folders.js'
import type { FolderContents } from './folders.js'
import type { QueryArgs } from './schemas.js'
import { resolveTarget } from './target.js'
import type { Target, Tool, ToolContext } from './types.js'

/** One line for each component reference that is not valid. The workbench uses the product as a target. */
const referenceWarnings = (
  context: ToolContext,
  target: Target,
  model: Model,
  componentType: string | undefined,
): string[] => {
  const product =
    target === 'workbench' ? (context.port.read()[context.stores.product] as Model | undefined) : undefined
  const result = validateModel(model, { targets: product === undefined ? [] : [product] })
  if (!result.ok) {
    return []
  }
  return result.warnings
    .filter(({ path }) => {
      if (path[0] !== 'entities' && path[0] !== 'assets') {
        return false
      }
      if (componentType === undefined) {
        return true
      }
      const owner = model[path[0]][path[1] as number]
      return owner.components[path[3] as number].type === componentType
    })
    .map(({ message }) => message)
}

/** The model of a target, with the scripts and the views of its component types. */
export const query: Tool<QueryArgs> = async (context, args) => {
  const target = resolveTarget(context, args.target)
  if (!target.ok) {
    return target
  }
  const { model } = target
  const { componentType } = args
  if (componentType !== undefined && !model.definitions.some((definition) => definition.id === componentType)) {
    return { ok: false, text: `The ${args.target} has no component type with the ID ${componentType}.` }
  }

  let folders: FolderContents
  try {
    folders = await readTargetFolders(target.folders)
  } catch (error) {
    if (error instanceof FolderError) {
      return { ok: false, text: error.message }
    }
    throw error
  }

  const referenceLines = referenceWarnings(context, args.target, model, componentType)

  const definitions = new Map(model.definitions.map((definition) => [definition.id, definition]))
  const counts = new Map<string, number>()
  for (const entity of model.entities) {
    for (const component of entity.components) {
      counts.set(component.type, (counts.get(component.type) ?? 0) + 1)
    }
  }

  const componentTypes = model.definitions
    .filter((definition) => componentType === undefined || definition.id === componentType)
    .map((definition) => ({
      id: definition.id,
      label: definition.label,
      fields: definition.fields.map((field) => ({
        id: field.id,
        label: field.label,
        type: field.type,
        ...(field.accept === undefined ? {} : { accept: field.accept }),
        ...(field.requires === undefined ? {} : { requires: field.requires }),
      })),
      scripts: folders.scripts
        .filter((script) => script.componentType === definition.id)
        .map(({ name, props }) => ({ name, props })),
      views: folders.views
        .filter((view) => view.componentType === definition.id)
        .map(({ name, kind, props }) => ({ name, kind, props })),
      components: counts.get(definition.id) ?? 0,
    }))

  const entities = model.entities
    .map((entity) => ({
      id: entity.id,
      enabled: entity.enabled,
      components: entity.components
        .filter((component) => componentType === undefined || component.type === componentType)
        .map((component) => {
          const definition = definitions.get(component.type)
          return {
            id: component.id,
            type: component.type,
            typeLabel: definition?.label ?? component.type,
            enabled: component.enabled,
            fields: (definition?.fields ?? [])
              .filter((field) => field.id in component.fields)
              .map((field) => ({ id: field.id, label: field.label, value: component.fields[field.id] })),
          }
        }),
    }))
    .filter((entity) => componentType === undefined || entity.components.length > 0)

  return {
    ok: true,
    value: { target: args.target, componentTypes, entities, warnings: [...folders.warnings, ...referenceLines] },
  }
}
