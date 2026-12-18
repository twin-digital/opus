export interface FakeProblem {
  readonly loc: readonly string[]
  readonly msg: string
  readonly type: string
}

export interface CheckedBody {
  /**
   * The parsed JSON, or the text when it is not JSON.
   */
  readonly body: unknown
  /**
   * The first problem, or null when the body is valid.
   */
  readonly problem: FakeProblem | null
}

const MIN_SIDE = 16
const MAX_SIDE = 768
const MAX_AREA = 512 * 512
const MAX_AREA_NO_BACKGROUND = 256 * 256
const KNOWN_KEYS: readonly string[] = ['description', 'image_size', 'no_background', 'seed']

const missing = (...path: string[]): FakeProblem => ({ loc: ['body', ...path], msg: 'Field required', type: 'missing' })
const notValid = (...path: string[]): FakeProblem => ({
  loc: ['body', ...path],
  msg: 'Not a valid value.',
  type: 'value_error',
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSide = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= MIN_SIDE && value <= MAX_SIDE && value % 4 === 0

/**
 * Returns the first problem of the `image_size` value, or null.
 */
const checkSize = (size: unknown): FakeProblem | null => {
  if (!isRecord(size)) {
    return notValid('image_size')
  }
  const keys = Object.keys(size)
  if (keys.length !== 2 || !('width' in size) || !('height' in size)) {
    return notValid('image_size')
  }
  const { width, height } = size
  if (!isSide(width)) {
    return notValid('image_size', 'width')
  }
  if (!isSide(height)) {
    return notValid('image_size', 'height')
  }
  if (width * height > MAX_AREA || ((width < 32 || height < 32) && width !== height)) {
    return notValid('image_size')
  }
  return null
}

const checkObject = (body: Record<string, unknown>): FakeProblem | null => {
  if (!('description' in body)) {
    return missing('description')
  }
  if (!('image_size' in body)) {
    return missing('image_size')
  }
  if (typeof body.description !== 'string' || body.description.length === 0) {
    return notValid('description')
  }
  const sizeProblem = checkSize(body.image_size)
  if (sizeProblem) {
    return sizeProblem
  }
  if ('no_background' in body) {
    const noBackground = body.no_background
    if (typeof noBackground !== 'boolean') {
      return notValid('no_background')
    }
    const { width, height } = body.image_size as { width: number; height: number }
    if (noBackground && width * height > MAX_AREA_NO_BACKGROUND) {
      return notValid('no_background')
    }
  }
  if ('seed' in body && body.seed !== null && !(typeof body.seed === 'number' && Number.isInteger(body.seed))) {
    return notValid('seed')
  }
  const extra = Object.keys(body).find((key) => !KNOWN_KEYS.includes(key))
  if (extra !== undefined) {
    return { loc: ['body', extra], msg: 'Extra inputs are not permitted', type: 'extra_forbidden' }
  }
  return null
}

const isText = (value: unknown): boolean => typeof value === 'string' && value.length > 0

/**
 * The first problem of an animate body: `first_frame.base64` and `action` are required.
 */
const checkAnimate = (body: Record<string, unknown>): FakeProblem | null => {
  const frame = body.first_frame
  if (!isRecord(frame) || !('base64' in frame)) {
    return missing('first_frame', ...(isRecord(frame) ? ['base64'] : []))
  }
  if (!isText(frame.base64)) {
    return notValid('first_frame', 'base64')
  }
  if (!('action' in body)) {
    return missing('action')
  }
  return isText(body.action) ? null : notValid('action')
}

/**
 * The first problem of a tileset body: `lower_description` and `upper_description` are required.
 */
const checkTileset = (body: Record<string, unknown>): FakeProblem | null => {
  for (const key of ['lower_description', 'upper_description']) {
    if (!(key in body)) {
      return missing(key)
    }
    if (!isText(body[key])) {
      return notValid(key)
    }
  }
  return null
}

export type BodyKind = 'image' | 'animate' | 'tileset'

const CHECKS: Record<BodyKind, (body: Record<string, unknown>) => FakeProblem | null> = {
  image: checkObject,
  animate: checkAnimate,
  tileset: checkTileset,
}

/**
 * Parses the text of a request body and finds the first problem, in the order of the
 * PixelLab check: JSON, object, missing keys, values, unknown keys. The animate and tileset
 * bodies check only their required keys.
 */
export const checkBody = (text: string, kind: BodyKind = 'image'): CheckedBody => {
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return { body: text, problem: { loc: ['body'], msg: 'Body is not JSON.', type: 'json_invalid' } }
  }
  if (!isRecord(body)) {
    return { body, problem: { loc: ['body'], msg: 'Body is not an object.', type: 'model_attributes_type' } }
  }
  return { body, problem: CHECKS[kind](body) }
}
