import { AUDIO_MEDIA_TYPES, acceptsMediaType, type ComponentTypeDefinition, type Id } from '@thrashplay/wishem-core'

export interface ImportTarget {
  type: Id
  field: Id
}

/**
 * The media types that the workbench imports, in the order of the texts.
 */
export const IMPORT_TYPES = ['image/png', 'image/jpeg', 'image/webp', ...AUDIO_MEDIA_TYPES] as const

export type ImportType = (typeof IMPORT_TYPES)[number]

/**
 * Whether an import type is an audio type.
 */
export const isAudioImport = (mediaType: ImportType): boolean =>
  (AUDIO_MEDIA_TYPES as readonly string[]).includes(mediaType)

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG = [0xff, 0xd8, 0xff]
const RIFF = [0x52, 0x49, 0x46, 0x46]
const WEBP = [0x57, 0x45, 0x42, 0x50]

const startsWith = (head: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  head.length >= offset + signature.length && signature.every((byte, index) => head[offset + index] === byte)

/**
 * The import type of the first bytes of a file (12 bytes are enough), or `undefined`.
 */
export const mediaTypeOf = (head: Uint8Array): ImportType | undefined => {
  if (startsWith(head, PNG)) {
    return 'image/png'
  }
  if (startsWith(head, JPEG)) {
    return 'image/jpeg'
  }
  if (startsWith(head, RIFF) && startsWith(head, WEBP, 8)) {
    return 'image/webp'
  }
  return undefined
}

const accepting = (
  definitions: readonly ComponentTypeDefinition[],
  mediaType: ImportType,
): ImportTarget | undefined => {
  for (const definition of definitions) {
    const field = definition.fields.find(
      (candidate) => candidate.type === 'bytes' && acceptsMediaType(candidate.accept ?? [], mediaType),
    )
    if (field) {
      return { type: definition.id, field: field.id }
    }
  }
  return undefined
}

/**
 * The import types that at least one `bytes` field of the definitions accepts, in the order of `IMPORT_TYPES`.
 */
export const importTypes = (definitions: readonly ComponentTypeDefinition[]): ImportType[] =>
  IMPORT_TYPES.filter((mediaType) => accepting(definitions, mediaType) !== undefined)

/**
 * The type and the field that hold the bytes of an imported file: the first definition with a `bytes` field that
 * accepts `mediaType`, and its first such field.
 */
export const importTarget = (
  definitions: readonly ComponentTypeDefinition[],
  mediaType: ImportType,
): ImportTarget | undefined => accepting(definitions, mediaType)

/**
 * The list of types for a text: `a`, `a and b`, or `a, b, and c`.
 */
export const typesText = (types: readonly ImportType[]): string => {
  if (types.length <= 1) {
    return types.join('')
  }
  if (types.length === 2) {
    return `${types[0]} and ${types[1]}`
  }
  return `${types.slice(0, -1).join(', ')}, and ${types[types.length - 1]}`
}
