const NAME = '[a-z0-9][a-z0-9!#$&^_.+-]*'
const HASH = /^sha256-[0-9a-f]{64}$/
const PATTERN = new RegExp(`^(?:\\*/\\*|${NAME}/\\*|${NAME}/${NAME})$`)
const CONCRETE = new RegExp(`^${NAME}/${NAME}$`)

/**
 * True for `sha256-` and 64 hexadecimal digits in lowercase.
 */
export const isBytesHash = (value: unknown): value is string => typeof value === 'string' && HASH.test(value)

/**
 * True for a media type or a pattern of media types in lowercase: type and subtype, type and a star, or two stars.
 */
export const isMediaTypePattern = (value: unknown): value is string => typeof value === 'string' && PATTERN.test(value)

/**
 * True when one item of `accept` matches `mediaType`. A `mediaType` of the wrong form matches nothing.
 *
 * The caller passes `<type>/<subtype>` in lowercase with no parameters. The function does not normalize.
 */
export const acceptsMediaType = (accept: readonly string[], mediaType: string): boolean => {
  if (!CONCRETE.test(mediaType)) {
    return false
  }
  const type = mediaType.slice(0, mediaType.indexOf('/'))
  return accept.some((item) => item === '*/*' || item === mediaType || item === `${type}/*`)
}

/**
 * True when one item of `accept` covers each media type of `pattern`.
 *
 * The star pair covers each pattern. `<type>/*` covers `<type>/*` and `<type>/<subtype>`. `<type>/<subtype>` covers only itself.
 */
export const coversMediaType = (accept: readonly string[], pattern: string): boolean => {
  const type = pattern.slice(0, pattern.indexOf('/'))
  return accept.some((item) => item === '*/*' || item === pattern || item === `${type}/*`)
}

/**
 * The media types that `audioMediaTypeOf` gives.
 */
export const AUDIO_MEDIA_TYPES = ['audio/ogg', 'audio/mpeg', 'audio/wav'] as const

export type AudioMediaType = (typeof AUDIO_MEDIA_TYPES)[number]

const startsWith = (head: Uint8Array, offset: number, text: string): boolean =>
  head.length >= offset + text.length &&
  Array.from(text).every((char, index) => head[offset + index] === char.charCodeAt(0))

/**
 * The audio media type of the first bytes of a file (12 bytes are enough), or `undefined`.
 *
 * OGG: `OggS` at byte 0. WAV: `RIFF` at byte 0 and `WAVE` at byte 8. MP3: `ID3` at byte 0, or an MPEG frame of layer III
 * (byte 0 is `FF`, byte 1 has the bits `111vv01p`, and `vv` is not `01`).
 */
export const audioMediaTypeOf = (head: Uint8Array): AudioMediaType | undefined => {
  if (startsWith(head, 0, 'OggS')) {
    return 'audio/ogg'
  }
  if (startsWith(head, 0, 'RIFF') && startsWith(head, 8, 'WAVE')) {
    return 'audio/wav'
  }
  if (startsWith(head, 0, 'ID3')) {
    return 'audio/mpeg'
  }
  if (head.length < 2 || head[0] !== 0xff) {
    return undefined
  }
  const second = head[1]
  const isLayer3 = (second & 0xe0) === 0xe0 && (second & 0x06) === 0x02
  return isLayer3 && (second & 0x18) !== 0x08 ? 'audio/mpeg' : undefined
}
