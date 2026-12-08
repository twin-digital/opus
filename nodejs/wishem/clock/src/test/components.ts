import type { Component, Id } from '@thrashplay/wishem-core'

const componentIds = new Map<string, Id>()

/**
 * A stable component ID for one component type of one entity.
 */
export const cid = (entity: Id, type: Id): Id => {
  const key = `${entity}|${type}`
  const known = componentIds.get(key)
  if (known !== undefined) {
    return known
  }
  const id = `c_00000000-0000-4000-8000-${String(componentIds.size + 1).padStart(12, '0')}`
  componentIds.set(key, id)
  return id
}

/**
 * An enabled component of the type, with the ID that `cid` gives for the entity and the type.
 */
export const comp = (entity: Id, type: Id, fields: Component['fields'] = {}): Component => ({
  id: cid(entity, type),
  type,
  enabled: true,
  fields,
})
