import { nameOf, validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, CodePart, ComponentOwner, Model } from '@thrashplay/wishem-core'
import { readCodeSidecars } from './code-state.js'
import type { FolderContents } from './folders.js'
import { helperFiles, importGraph, importersOf } from './helper-files.js'
import type { HelperFolder } from './helper-files.js'
import type { QueryArgs } from './schemas.js'
import { resolveTarget } from './target.js'
import type { Target, Tool, ToolContext, ToolResult } from './types.js'

/**
 * One line for each component reference that is not valid. The workbench uses the product as a target.
 */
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

const helpersOf = (part: CodePart | undefined, folder: HelperFolder) =>
  part === undefined ?
    Promise.resolve([])
  : importGraph(part, folder).then((graph) =>
      Promise.all(
        helperFiles(part, folder).map(async (file) => ({
          file,
          importedBy: await importersOf(part, folder, file, graph),
        })),
      ),
    )

const run = async (context: ToolContext, args: QueryArgs): Promise<ToolResult> => {
  const target = resolveTarget(context, args.target)
  if (!target.ok) {
    return target
  }
  const { model } = target
  const { componentType } = args
  if (componentType !== undefined && !model.definitions.some((definition) => definition.id === componentType)) {
    return { ok: false, text: `The ${args.target} has no component type with the ID ${componentType}.` }
  }

  const part = context.port.read()[context.codeParts[args.target]] as CodePart | undefined
  const folders: FolderContents = part === undefined ? { scripts: [], views: [], warnings: [] } : readCodeSidecars(part)

  const referenceLines = referenceWarnings(context, args.target, model, componentType)

  const definitions = new Map(model.definitions.map((definition) => [definition.id, definition]))
  const byteIndex = (context.port.read()[context.byteIndexes[args.target]] ?? {}) as ByteIndexPart
  const counts = new Map<string, number>()
  const uses = new Map<string, number>()
  for (const owner of [...model.entities, ...model.assets]) {
    for (const component of owner.components) {
      counts.set(component.type, (counts.get(component.type) ?? 0) + 1)
      for (const field of definitions.get(component.type)?.fields ?? []) {
        const value = component.fields[field.id]
        if (field.type === 'asset' && typeof value === 'string') {
          uses.set(value, (uses.get(value) ?? 0) + 1)
        } else if (field.type === 'image-list' && Array.isArray(value)) {
          for (const item of value as readonly unknown[]) {
            const candidate = (item as { candidate?: unknown } | null)?.candidate
            if (typeof candidate === 'string') {
              uses.set(candidate, (uses.get(candidate) ?? 0) + 1)
            }
          }
        } else if (field.type === 'asset-list' && Array.isArray(value)) {
          for (const item of value) {
            if (typeof item === 'string') {
              uses.set(item, (uses.get(item) ?? 0) + 1)
            }
          }
        }
      }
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

  const storage = context.bytes[args.target]

  const owners = (list: readonly ComponentOwner[], isAsset = false) =>
    list
      .map((owner) => ({
        id: owner.id,
        ...(isAsset ? { name: nameOf(owner, model.definitions) } : {}),
        enabled: owner.enabled,
        components: owner.components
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
                .map((field) => {
                  const value = component.fields[field.id]
                  const entry = typeof value === 'string' ? (byteIndex[value] ?? null) : null
                  const file =
                    isAsset && field.type === 'bytes' ? storage?.fileOf(owner.id, component.id, field.id) : undefined
                  return {
                    id: field.id,
                    label: field.label,
                    value,
                    ...(field.type === 'bytes' ? { bytes: entry } : {}),
                    ...(file === undefined ? {} : { file }),
                  }
                }),
            }
          }),
      }))
      .filter((owner) => componentType === undefined || owner.components.length > 0)

  const entities = owners(model.entities)
  const assets = owners(model.assets, true).map((asset) => ({
    id: asset.id,
    ...(asset.name === undefined ? {} : { name: asset.name }),
    enabled: asset.enabled,
    uses: uses.get(asset.id) ?? 0,
    components: asset.components,
  }))

  return {
    ok: true,
    value: {
      target: args.target,
      componentTypes,
      entities,
      assets,
      helpers: { scripts: await helpersOf(part, 'scripts'), views: await helpersOf(part, 'views') },
      warnings: [...folders.warnings, ...referenceLines],
    },
  }
}

/**
 * The model of a target, with the scripts and the views of its component types.
 */
export const query: Tool<QueryArgs> = (context, args) => run(context, args)
