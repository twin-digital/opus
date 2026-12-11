export type IdPrefix = 'ct' | 'fld' | 'e' | 'c'

/**
 * A new ID: the prefix, an underscore, and a lowercase UUID.
 */
export const newId = (prefix: IdPrefix): string => `${prefix}_${crypto.randomUUID()}`
