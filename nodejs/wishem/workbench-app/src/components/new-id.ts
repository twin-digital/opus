import type { Id } from '@thrashplay/wishem-core'

/**
 * A new ID: the prefix, an underscore, and a UUID in lowercase.
 */
export const newId = (prefix: 'ct' | 'fld'): Id => `${prefix}_${crypto.randomUUID()}`
