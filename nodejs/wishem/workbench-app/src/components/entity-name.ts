import { nameOf } from '@thrashplay/wishem-core'
import type { ComponentOwner, ComponentTypeDefinition, Entity, Id } from '@thrashplay/wishem-core'

export { nameOf }

/**
 * The labels of the component types of the owner, in the order of the components.
 */
export const typeLabels = (
  owner: ComponentOwner,
  definitions: readonly ComponentTypeDefinition[],
): string | undefined => {
  const labels = owner.components.flatMap((component) => {
    const definition = definitions.find(({ id }) => id === component.type)
    return definition ? [definition.label] : []
  })
  return labels.length === 0 ? undefined : labels.join(', ')
}

/**
 * The file name of the path with no folder and no last extension: `iron-ring` for `assets/iron-ring.png`.
 */
export const fileStem = (path: string): string | undefined => {
  const file = path.slice(path.lastIndexOf('/') + 1)
  const dot = file.lastIndexOf('.')
  const stem = dot > 0 ? file.slice(0, dot) : file
  return stem === '' ? undefined : stem
}

/**
 * The name of the entity, else the labels of its component types, else `No components`.
 */
export const entityName = (entity: Entity, definitions: readonly ComponentTypeDefinition[]): string =>
  nameOf(entity, definitions) ?? typeLabels(entity, definitions) ?? 'No components'

/**
 * The first 10 characters of the ID.
 */
export const shortId = (id: Id): string => id.slice(0, 10)
