import type { ComponentOwner, ComponentTypeDefinition, Entity, FieldDefinition, Id } from '@thrashplay/wishem-core'

const isNameField = (field: FieldDefinition): boolean =>
  field.type === 'string' && field.label.trim().toLowerCase() === 'name'

/**
 * The value of the first `string` field with the label `Name` that is not empty, with no spaces at its ends.
 */
export const nameOf = (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]): string | undefined => {
  for (const component of owner.components) {
    const definition = definitions.find(({ id }) => id === component.type)
    for (const field of definition?.fields ?? []) {
      const value = component.fields[field.id]
      if (isNameField(field) && typeof value === 'string' && value.trim() !== '') {
        return value.trim()
      }
    }
  }
  return undefined
}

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
