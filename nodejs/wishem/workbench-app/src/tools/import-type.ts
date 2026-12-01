import { acceptsMediaType, type ComponentTypeDefinition, type Id } from '@thrashplay/wishem-core'

export interface ImportTarget {
  type: Id
  field: Id
}

/**
 * The type and the field that hold the bytes of an imported PNG file: the first definition with a `bytes` field that
 * accepts `image/png`, and its first such field.
 */
export const importTarget = (definitions: readonly ComponentTypeDefinition[]): ImportTarget | undefined => {
  for (const definition of definitions) {
    const field = definition.fields.find(
      (candidate) => candidate.type === 'bytes' && acceptsMediaType(candidate.accept ?? [], 'image/png'),
    )
    if (field) {
      return { type: definition.id, field: field.id }
    }
  }
  return undefined
}
