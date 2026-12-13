import {
  AUDIO_MEDIA_TYPES,
  acceptsMediaType,
  audioMediaTypeOf,
  type ComponentTypeDefinition,
  type Id,
} from '@thrashplay/wishem-core'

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
  return audioMediaTypeOf(head)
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

/**
 * The text of a product with no `bytes` field for an import type.
 */
export const NO_TYPE_TEXT =
  'The product has no component type for images or sounds. Make the wish "Add an image type for PNG, JPEG, and WebP files" or the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.'

/**
 * The text of a product with no `bytes` field for an image import type.
 */
export const NO_IMAGE_TEXT =
  'The product has no component type for images. Make the wish "Add an image type for PNG, JPEG, and WebP files", and then import the file again.'

/**
 * The text of a product with no `bytes` field for an audio import type.
 */
export const NO_SOUND_TEXT =
  'The product has no component type for sounds. Make the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.'

/**
 * The text of a file that no field accepts, or `undefined` when a field accepts it.
 *
 * The order: no import type at all, no type of the kind of the file (image or audio), and then the list of the import
 * types of the product.
 */
export const refusalText = (
  definitions: readonly ComponentTypeDefinition[],
  mediaType: ImportType | undefined,
): string | undefined => {
  const types = importTypes(definitions)
  if (types.length === 0) {
    return NO_TYPE_TEXT
  }
  if (mediaType !== undefined) {
    const audio = isAudioImport(mediaType)
    if (!types.some((type) => isAudioImport(type) === audio)) {
      return audio ? NO_SOUND_TEXT : NO_IMAGE_TEXT
    }
    if (types.includes(mediaType)) {
      return undefined
    }
  }
  return `The product imports only ${typesText(types)} files.`
}
