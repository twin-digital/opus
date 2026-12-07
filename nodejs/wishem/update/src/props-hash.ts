import type { FieldValue } from '@thrashplay/wishem-core'

const OFFSET = 0xcbf29ce484222325n
const PRIME = 0x100000001b3n
const MASK = 0xffffffffffffffffn

/**
 * The hash of a list of props: FNV-1a with 64 bits over the UTF-16 code units of the JSON text of the pairs of a
 * field ID and its value (`null` for no value). Gives `fnv1a64-` and 16 lowercase hexadecimal digits. It uses no
 * Node.js API.
 */
export const propsHash = (fields: readonly string[], values: readonly (FieldValue | undefined)[]): string => {
  const text = JSON.stringify(fields.map((field, index) => [field, values[index] ?? null]))
  let hash = OFFSET
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash ^ BigInt(text.charCodeAt(index))) * PRIME) & MASK
  }
  return `fnv1a64-${hash.toString(16).padStart(16, '0')}`
}
