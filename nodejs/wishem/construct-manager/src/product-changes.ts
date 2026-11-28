import { isEqual, storeInputs } from '@thrashplay/wishem-core'
import type { Component, Entity, Model } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'

/** True when the components have the same IDs and types, in the same order. */
const sameComponents = (a: Entity, b: Entity): boolean =>
  a.components.length === b.components.length &&
  a.components.every((component, index) => {
    const other = b.components[index]
    return component.id === other.id && component.type === other.type
  })

/** True when the entities that both models hold are in the same order and have the same components. */
const commonEntitiesMatch = (before: Model, after: Model): boolean => {
  const beforeIds = new Set(before.entities.map((entity) => entity.id))
  const afterIds = new Set(after.entities.map((entity) => entity.id))
  const kept = before.entities.filter((entity) => afterIds.has(entity.id))
  const next = after.entities.filter((entity) => beforeIds.has(entity.id))
  return kept.every((entity, index) => {
    const other = next[index] as Entity | undefined
    return entity.id === other?.id && sameComponents(entity, other)
  })
}

/** True when an added entity holds the ID of a component of a removed entity. */
const reusesRemovedComponentId = (before: Model, after: Model): boolean => {
  const beforeIds = new Set(before.entities.map((entity) => entity.id))
  const afterIds = new Set(after.entities.map((entity) => entity.id))
  const removed = new Set(
    before.entities
      .filter((entity) => !afterIds.has(entity.id))
      .flatMap((entity) => entity.components.map((c) => c.id)),
  )
  return after.entities
    .filter((entity) => !beforeIds.has(entity.id))
    .some((entity) => entity.components.some((component) => removed.has(component.id)))
}

/** True when the part inputs cannot make the change. */
const needsReplace = (before: Model, after: Model): boolean =>
  !isEqual({ definitions: before.definitions, entities: [] }, { definitions: after.definitions, entities: [] }) ||
  !commonEntitiesMatch(before, after) ||
  reusesRemovedComponentId(before, after)

/** The IDs of the entities that a value names, by the type of its field. */
const namedBy = (model: Model, componentType: string, field: string, value: unknown): string[] => {
  const type = model.definitions
    .find((definition) => definition.id === componentType)
    ?.fields.find((candidate) => candidate.id === field)?.type
  if (type === 'reference' && typeof value === 'string') {
    return [value]
  }
  if (type === 'reference-list' && Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }
  return []
}

/**
 * The inputs that change a product construct from the model `before` to the model `after`.
 * When the definitions, the order of the common entities, and their component IDs and types are equal, and no
 * added entity holds the component ID of a removed entity, the inputs are
 * in four phases: one `<storeId>/add-entity` for each added entity (with an `index` unless it goes last), then
 * the `<storeId>/set-field` and `<storeId>/clear-field` inputs of the values, then one
 * `<storeId>/set-entity-enabled` or `<storeId>/set-component-enabled` for each changed flag, then
 * `<storeId>/clear-field` for the references between removed entities and one `<storeId>/remove-entity` for each
 * removed entity.
 * A reference or a list that names an entity that a later input adds waits for a `set-field`.
 * Else one `<storeId>/replace-model`. An empty list when the models are equal. Default `storeId`: `store`.
 */
export const productChanges = (before: Model, after: Model, storeId = 'store'): Input[] => {
  if (isEqual(before, after)) {
    return []
  }
  const inputs = storeInputs(storeId)
  if (needsReplace(before, after)) {
    return [inputs.replaceModel(after)]
  }
  const beforeById = new Map(before.entities.map((entity) => [entity.id, entity]))
  const afterIds = new Set(after.entities.map((entity) => entity.id))
  const stored = before.entities.map((entity) => entity.id)
  const later: Input[] = []

  const additions: Input[] = []
  for (const [at, entity] of after.entities.entries()) {
    if (beforeById.has(entity.id)) {
      continue
    }
    const previous = after.entities[at - 1] as Entity | undefined
    const position = previous ? stored.indexOf(previous.id) + 1 : 0
    const end = position === stored.length
    stored.splice(position, 0, entity.id)
    const components: Entity['components'] = entity.components.map((component) => {
      const kept: Component['fields'] = {}
      for (const [field, value] of Object.entries(component.fields)) {
        if (namedBy(after, component.type, field, value).every((id) => stored.includes(id))) {
          kept[field] = value
        } else {
          later.push(inputs.setField({ component: component.id, field, value }))
        }
      }
      return { ...component, fields: kept }
    })
    additions.push(inputs.addEntity({ id: entity.id, enabled: entity.enabled, components }, end ? undefined : position))
  }

  const values = after.entities.flatMap((entity) => {
    const old = beforeById.get(entity.id)
    if (!old) {
      return []
    }
    return entity.components.flatMap((component, index) => {
      const { fields } = component
      const oldFields = old.components[index].fields
      return [
        ...Object.entries(fields).flatMap(([field, value]) =>
          Object.hasOwn(oldFields, field) && isEqual(oldFields[field], value) ?
            []
          : [inputs.setField({ component: component.id, field, value })],
        ),
        ...Object.keys(oldFields)
          .filter((field) => !Object.hasOwn(fields, field))
          .map((field) => inputs.clearField({ component: component.id, field })),
      ]
    })
  })

  const flags = after.entities.flatMap((entity) => {
    const old = beforeById.get(entity.id)
    if (!old) {
      return []
    }
    return [
      ...(entity.enabled === old.enabled ?
        []
      : [inputs.setEntityEnabled({ entity: entity.id, enabled: entity.enabled })]),
      ...entity.components.flatMap((component, index) =>
        component.enabled === old.components[index].enabled ?
          []
        : [inputs.setComponentEnabled({ component: component.id, enabled: component.enabled })],
      ),
    ]
  })

  const removed = before.entities.filter((entity) => !afterIds.has(entity.id))
  const removedIds = new Set(removed.map((entity) => entity.id))
  const clears = removed.flatMap((entity) =>
    entity.components.flatMap((component) =>
      Object.entries(component.fields)
        .filter(([field, value]) =>
          namedBy(before, component.type, field, value).some((id) => id !== entity.id && removedIds.has(id)),
        )
        .map(([field]) => inputs.clearField({ component: component.id, field })),
    ),
  )

  return [
    ...additions,
    ...values,
    ...later,
    ...flags,
    ...clears,
    ...removed.map((entity) => inputs.removeEntity(entity.id)),
  ]
}
