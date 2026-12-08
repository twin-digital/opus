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
