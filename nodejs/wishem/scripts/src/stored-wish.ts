/**
 * The author of a stored wish.
 */
export type WishAuthor = 'designer' | 'agent'

/**
 * The wish that a script sidecar keeps for its component type.
 */
export interface StoredWish {
  readonly text: string
  readonly by: WishAuthor
}

/**
 * The most characters in the text of a stored wish.
 */
export const STORED_WISH_LIMIT = 20000

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isAuthor = (value: unknown): value is WishAuthor => value === 'designer' || value === 'agent'

/**
 * Reads the key `wish` of a script sidecar. `file` is the name of the sidecar file, for the problem text.
 * A sidecar with no key `wish` gives `{}`. A value that is not correct gives a problem text and no wish.
 */
export const parseStoredWish = (file: string, sidecar: unknown): { wish?: StoredWish; problem?: string } => {
  if (!isObject(sidecar) || !('wish' in sidecar)) {
    return {}
  }
  const { wish } = sidecar
  if (
    isObject(wish) &&
    typeof wish.text === 'string' &&
    wish.text.length >= 1 &&
    wish.text.length <= STORED_WISH_LIMIT &&
    isAuthor(wish.by)
  ) {
    return { wish: { text: wish.text, by: wish.by } }
  }
  return { problem: `The stored wish of ${file} is not correct.` }
}

// The package has neither DOM types nor Node.js types. Every runtime has TextEncoder.
declare const TextEncoder: new () => { encode: (text: string) => Uint8Array }

const FNV_OFFSET = 0xcbf29ce484222325n
const FNV_PRIME = 0x100000001b3n

/**
 * The mark of a text: `fnv1a64-` and 16 lowercase hexadecimal digits of the 64-bit FNV-1a hash of its UTF-8 bytes.
 * The mark is for identity, not for security.
 */
export const codeMark = (text: string): string => {
  let hash = FNV_OFFSET
  for (const byte of new TextEncoder().encode(text)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * FNV_PRIME)
  }
  return `fnv1a64-${hash.toString(16).padStart(16, '0')}`
}

/**
 * The value of the key `wishCode`: the mark of the wish text (empty with no wish), U+0000, and the code text.
 */
export const wishCodeMark = (wish: string | undefined, code: string): string => codeMark(`${wish ?? ''}\u0000${code}`)
