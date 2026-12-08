import type { Model } from '@thrashplay/wishem-core'
import type { PlayTestValue } from './types.js'

/**
 * The value items of the components of `read` that the entities of the model have, in the order of `read`.
 */
export const valuesOf = (model: Model, read: readonly string[]): PlayTestValue[] =>
  read.flatMap((id) =>
    model.entities.flatMap((entity) =>
      entity.components
        .filter((component) => component.id === id)
        .map((component) => {
          const definition = model.definitions.find((candidate) => candidate.id === component.type)
          return {
            id,
            entity: entity.id,
            type: component.type,
            typeLabel: definition?.label ?? component.type,
            enabled: component.enabled,
            fields: (definition?.fields ?? [])
              .filter((field) => field.id in component.fields)
              .map((field) => ({ id: field.id, label: field.label, value: component.fields[field.id] })),
          }
        }),
    ),
  )
