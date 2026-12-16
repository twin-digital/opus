import type { ComponentOwner, Model, ComponentTypeDefinition, FieldDefinition, FieldValue, Id } from './model.js'

/**
 * A `Name` field of an owner.
 */
export interface NameFieldPlace {
  /**
   * The index of the component in the owner.
   */
  component: number
  field: Id
  /**
   * The value of the field, or `undefined` when the component has no value for it.
   */
  value: FieldValue | undefined
}

/**
 * True for a `string` field whose label is `Name`, with the case and the spaces at the ends of the label ignored.
 */
export const isNameField = (field: FieldDefinition): boolean =>
  field.type === 'string' && field.label.trim().toLowerCase() === 'name'

/**
 * Each `Name` field of the owner, in the order of the components and then of the fields. A disabled component counts. A component whose type has no definition gives no field.
 */
export const nameFields = (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]): NameFieldPlace[] =>
  owner.components.flatMap((component, index) => {
    const definition = definitions.find(({ id }) => id === component.type)
    return (definition?.fields ?? [])
      .filter(isNameField)
      .map((field) => ({ component: index, field: field.id, value: component.fields[field.id] }))
  })

/**
 * The first `Name` field whose value is a string that is not empty after a trim of its ends.
 */
export const nameFieldOf = (
  owner: ComponentOwner,
  definitions: readonly ComponentTypeDefinition[],
): NameFieldPlace | undefined =>
  nameFields(owner, definitions).find(({ value }) => typeof value === 'string' && value.trim() !== '')

/**
 * The trimmed value of the name field of the owner, or `undefined`.
 */
export const nameOf = (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]): string | undefined => {
  const place = nameFieldOf(owner, definitions)
  return typeof place?.value === 'string' ? place.value.trim() : undefined
}

/**
 * The labels of the component types of the owner, in the order of the components, joined with `, `. A disabled component counts. A component whose type has no definition gives no label. Gives `undefined` for no label.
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
 * The text of each entity, in the order of the entities. An entity with a name gets the name. Each other entity gets its base text (`typeLabels`, else `No components`), and the n-th entity (n of 2 or more) with the same base text gets `<base> <n>`.
 */
export const entityNames = (model: Pick<Model, 'definitions' | 'entities'>): Map<Id, string> => {
  const names = new Map<Id, string>()
  const counts = new Map<string, number>()
  for (const entity of model.entities) {
    const name = nameOf(entity, model.definitions)
    if (name !== undefined) {
      names.set(entity.id, name)
      continue
    }
    const base = typeLabels(entity, model.definitions) ?? 'No components'
    const count = (counts.get(base) ?? 0) + 1
    counts.set(base, count)
    names.set(entity.id, count === 1 ? base : `${base} ${String(count)}`)
  }
  return names
}
