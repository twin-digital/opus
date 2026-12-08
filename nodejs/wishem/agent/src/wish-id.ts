import { randomUUID } from 'node:crypto'

export { isWishId } from './wishes/ids.js'

/**
 * `wish-` and a new UUID in lowercase.
 */
export const newWishId = (): string => `wish-${randomUUID()}`
