import { randomUUID } from 'node:crypto'

export type IdPrefix = 'ct' | 'fld' | 'e' | 'a' | 'c'

/**
 * A new ID: the prefix of its kind and a UUID in lowercase.
 */
export const newId = (prefix: IdPrefix): string => `${prefix}_${randomUUID()}`
