import type { Asset, ComponentOwner, ComponentTypeDefinition, Entity } from '@thrashplay/wishem-core'
import { entityName } from './entity-name.js'
import { assetLabel } from './assets.js'

/**
 * True when the trimmed text is empty, or when one term holds it. Upper case and lower case are equal.
 */
export const matchesFilter = (text: string, terms: readonly string[]): boolean => {
  const needle = text.trim().toLowerCase()
  return needle === '' || terms.some((term) => term.toLowerCase().includes(needle))
}

const componentLabels = (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]): string[] =>
  owner.components.flatMap((component) => {
    const definition = definitions.find(({ id }) => id === component.type)
    return definition ? [definition.label] : []
  })

/**
 * The name of the entity, the label of each of its component types, and its ID.
 */
export const entityTerms = (entity: Entity, definitions: readonly ComponentTypeDefinition[]): readonly string[] => [
  entityName(entity, definitions),
  ...componentLabels(entity, definitions),
  entity.id,
]

/**
 * The label of the asset, the label of each of its component types, its ID, and the file name of each path.
 */
export const assetTerms = (
  asset: Asset,
  definitions: readonly ComponentTypeDefinition[],
  paths?: readonly string[],
): readonly string[] => [
  assetLabel(asset, definitions, paths),
  ...componentLabels(asset, definitions),
  asset.id,
  ...(paths ?? []).map((path) => path.slice(path.lastIndexOf('/') + 1)),
]
