import type { ComponentOwner, ComponentTypeDefinition, Entity } from '@thrashplay/wishem-core'
import { entityName } from './entity-name.js'

/**
 * True when the trimmed text is empty, or when one term holds it. Upper case and lower case are equal.
 */
export const matchesFilter = (text: string, terms: readonly string[]): boolean => {
  const needle = text.trim().toLowerCase()
  return needle === '' || terms.some((term) => term.toLowerCase().includes(needle))
}

export const componentLabels = (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]): string[] =>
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
