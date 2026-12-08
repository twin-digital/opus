import type { Id, Model } from '@thrashplay/wishem-core'
import type { ViewTable } from './collect-views.js'
import { mappedProps } from './field-names.js'

/**
 * A reference that names an entity that is already on the path from the top level.
 */
export interface HoldCycle {
  sidecar: string
  /**
   * The component type of the holder.
   */
  componentType: Id
  field: Id
  holder: Id
  entity: Id
}

export interface Holds {
  /**
   * The entities that a reference field or reference-list field of each component with a view names, not counting a reference to itself.
   */
  held: ReadonlySet<Id>
  /**
   * The references that close a cycle, found from the entities that are not held and then from the others.
   */
  cycles: HoldCycle[]
}

/**
 * The held entities and the cycles of references, for a table of views and a model.
 */
export const findHolds = (views: ViewTable, model: Model): Holds => {
  const ids = new Set(model.entities.map(({ id }) => id))
  const definitions = new Map(model.definitions.map((definition) => [definition.id, definition]))
  const edges = new Map<Id, HoldCycle[]>()
  const held = new Set<Id>()

  for (const { id: holder, components } of model.entities) {
    const own: HoldCycle[] = []
    for (const component of components) {
      const definition = definitions.get(component.type)
      const view = views.get(component.type)
      if (!definition || !view) {
        continue
      }
      const fields = new Map(mappedProps(view.props, definition).props.map(({ field }) => [field.id, field]))
      for (const field of fields.values()) {
        const value = component.fields[field.id]
        const names =
          field.type === 'reference' && typeof value === 'string' ? [value]
          : field.type === 'reference-list' && Array.isArray(value) ? (value as readonly Id[])
          : []
        for (const entity of names) {
          if (!ids.has(entity)) {
            continue
          }
          own.push({ sidecar: view.sidecar, componentType: definition.id, field: field.id, holder, entity })
          if (entity !== holder) {
            held.add(entity)
          }
        }
      }
    }
    edges.set(holder, own)
  }

  const cycles: HoldCycle[] = []
  const visited = new Set<Id>()
  const path = new Set<Id>()
  const visit = (id: Id) => {
    visited.add(id)
    path.add(id)
    for (const edge of edges.get(id) ?? []) {
      if (path.has(edge.entity)) {
        cycles.push(edge)
      } else if (!visited.has(edge.entity)) {
        visit(edge.entity)
      }
    }
    path.delete(id)
  }
  for (const { id } of model.entities) {
    if (!held.has(id) && !visited.has(id)) {
      visit(id)
    }
  }
  for (const { id } of model.entities) {
    if (!visited.has(id)) {
      visit(id)
    }
  }

  return { held, cycles }
}
