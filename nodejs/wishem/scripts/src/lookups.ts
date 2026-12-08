import type { ByteEntry, ByteIndexPart, Component, Entity, Id, Model, PropMap } from '@thrashplay/wishem-core'
import type { ComponentInfo, EntityInfo, Lookups, PropValue } from './types.js'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const freezeItem = (item: unknown) =>
  isRecord(item) ?
    Object.freeze({ ...item, ...(isRecord(item.notes) ? { notes: Object.freeze({ ...item.notes }) } : {}) })
  : item

/**
 * A frozen copy of a list, with a frozen copy of each object item and of its `notes`.
 */
const freezeValue = (value: unknown): PropValue =>
  Array.isArray(value) ?
    (Object.freeze((value as readonly unknown[]).map(freezeItem)) as PropValue)
  : (value as PropValue)

/**
 * The lookups of a model. `propMapOf` gives the prop map of a component type, or no value when it has no script.
 * `byteIndex` is the part of a byte index for the lookup `bytes`.
 */
export const createLookups = (
  model: Model,
  propMapOf: (componentType: Id) => PropMap | undefined,
  byteIndex?: ByteIndexPart,
): Lookups => {
  const entityById = new Map<Id, Entity>()
  const componentById = new Map<Id, { entity: Entity; component: Component }>()
  for (const entity of model.entities) {
    entityById.set(entity.id, entity)
    for (const component of entity.components) {
      componentById.set(component.id, { entity, component })
    }
  }

  const componentInfos = new Map<Id, ComponentInfo>()
  const entityInfos = new Map<Id, EntityInfo>()

  const infoOfComponent = (entity: Entity, component: Component): ComponentInfo => {
    let info = componentInfos.get(component.id)
    if (!info) {
      const map = propMapOf(component.type)
      const props =
        map ?
          Object.freeze(
            Object.fromEntries(
              Object.entries(map).map(([name, field]) => [name, freezeValue(component.fields[field])]),
            ),
          )
        : undefined
      info = Object.freeze({
        id: component.id,
        entity: entity.id,
        componentType: component.type,
        enabled: component.enabled,
        props,
      })
      componentInfos.set(component.id, info)
    }
    return info
  }

  const infoOfEntity = (entity: Entity): EntityInfo => {
    let info = entityInfos.get(entity.id)
    if (!info) {
      info = Object.freeze({
        id: entity.id,
        enabled: entity.enabled,
        components: Object.freeze(entity.components.map((component) => infoOfComponent(entity, component))),
      })
      entityInfos.set(entity.id, info)
    }
    return info
  }

  const entryOf = (hash: string): ByteEntry | undefined => {
    const entry = byteIndex !== undefined && Object.hasOwn(byteIndex, hash) ? byteIndex[hash] : undefined
    return entry && (Object.isFrozen(entry) ? entry : Object.freeze({ ...entry }))
  }

  return {
    bytes: entryOf,
    entity: (id) => {
      const entity = entityById.get(id)
      return entity && infoOfEntity(entity)
    },
    component: (id) => {
      const found = componentById.get(id)
      return found && infoOfComponent(found.entity, found.component)
    },
    components: (entityId, componentType) => {
      const entity = entityById.get(entityId)
      return Object.freeze(
        entity ?
          entity.components
            .filter((component) => component.type === componentType)
            .map((component) => infoOfComponent(entity, component))
        : [],
      )
    },
    entitiesWith: (componentType) =>
      Object.freeze(
        model.entities
          .filter((entity) => entity.components.some((component) => component.type === componentType))
          .map(infoOfEntity),
      ),
  }
}
