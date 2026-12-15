import type { ComponentTypeDefinition, Entity, Id } from './model.js'
import type { NewComponent, NewEntity } from './store.js'

/**
 * The prefix of a new ID: `e` for the entity, `c` for a component.
 */
export type DuplicateIdPrefix = 'e' | 'c'

/**
 * The copy of an entity, for an `add-entity` input. Each component gets a new ID in the same order. A `component` value and each item of a
 * `component-list` value that is a component of the original name the copy of that component. Each other value stays. The original does not change.
 */
export const duplicateEntity = (
  entity: Entity,
  definitions: readonly ComponentTypeDefinition[],
  makeId: (prefix: DuplicateIdPrefix) => Id,
): NewEntity => {
  const ids = new Map<Id, Id>(entity.components.map((component) => [component.id, makeId('c')]))
  const id = makeId('e')
  const components = entity.components.map((component): NewComponent => {
    const definition = definitions.find((candidate) => candidate.id === component.type)
    const fields = { ...component.fields }
    for (const field of definition?.fields ?? []) {
      const value = fields[field.id]
      if (field.type === 'component' && typeof value === 'string') {
        const mapped = ids.get(value)
        if (mapped !== undefined) {
          fields[field.id] = mapped
        }
      } else if (field.type === 'component-list' && Array.isArray(value)) {
        fields[field.id] = (value as readonly unknown[]).map((item) =>
          typeof item === 'string' ? (ids.get(item) ?? item) : item,
        ) as Id[]
      }
    }
    return { id: ids.get(component.id) ?? '', type: component.type, enabled: component.enabled, fields }
  })
  return { id, enabled: entity.enabled, components }
}
