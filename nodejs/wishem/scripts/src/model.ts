/**
 * An ask of a stage to the model service of its host.
 */
export interface ModelRequest {
  model: string
  system: string
  text: string
  images: readonly Uint8Array[]
}

/**
 * The answer of the model service: the text and the count of tokens of the ask.
 */
export interface ModelAnswer {
  text: string
  tokens: number
}

/**
 * The model service of a task. `criteriaMark` is `none` when the host has no criteria.
 */
export interface TaskModel {
  readonly criteriaMark: string
  ask(request: ModelRequest): Promise<ModelAnswer>
}

/**
 * The error of a model command that timed out or failed. A judge stage treats it as an invalid sample.
 */
export class ModelCommandError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ModelCommandError'
  }
}

const OFFSET = 0xcbf29ce484222325n
const PRIME = 0x100000001b3n
const MASK = 0xffffffffffffffffn

const utf8 = (text: string): number[] => {
  const bytes: number[] = []
  for (const char of text) {
    let code = char.codePointAt(0) ?? 0
    if (code >= 0xd800 && code <= 0xdfff) {
      code = 0xfffd
    }
    if (code < 0x80) {
      bytes.push(code)
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    } else {
      bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    }
  }
  return bytes
}

/**
 * The mark of a text of criteria: the first 12 hexadecimal digits of its FNV-1a hash of 64 bits.
 */
export const criteriaMarkOf = (criteria: string): string => {
  let hash = OFFSET
  for (const byte of utf8(criteria)) {
    hash = ((hash ^ BigInt(byte)) * PRIME) & MASK
  }
  return hash.toString(16).padStart(16, '0').slice(0, 12)
}

/**
 * The file name of the picture at an index of a model ask: `a.png` to `z.png` for the first 26, then `p27.png`,
 * `p28.png`, and so on. The names are unique and keep the order of the pictures.
 */
export const pictureFileName = (index: number): string =>
  index < 26 ? `${String.fromCharCode(97 + index)}.png` : `p${String(index + 1).padStart(2, '0')}.png`
