import type { ComponentTypeDefinition, Entity, Id } from '@thrashplay/wishem-core'

/**
 * The label of the type of each component of the entity, in the order of the components, or `No components`.
 */
export const entityName = (entity: Entity, definitions: readonly ComponentTypeDefinition[]): string => {
  const labels = entity.components.flatMap((component) => {
    const definition = definitions.find(({ id }) => id === component.type)
    return definition ? [definition.label] : []
  })
  return labels.length === 0 ? 'No components' : labels.join(', ')
}

/**
 * The first 10 characters of the ID.
 */
export const shortId = (id: Id): string => id.slice(0, 10)
