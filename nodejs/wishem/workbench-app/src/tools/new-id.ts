export type IdPrefix = 'ct' | 'fld' | 'e' | 'c'

/**
 * An ID of the form `<prefix>_<lowercase UUID>`.
 */
export const newId = (prefix: IdPrefix): string => `${prefix}_${crypto.randomUUID()}`
