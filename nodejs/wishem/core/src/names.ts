import type { ComponentOwner, ComponentTypeDefinition, FieldDefinition, FieldValue, Id } from './model.js'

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
