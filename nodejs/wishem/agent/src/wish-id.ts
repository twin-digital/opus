import { randomUUID } from 'node:crypto'

const WISH_ID = /^wish-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** `wish-` and a new UUID in lowercase. */
export const newWishId = (): string => `wish-${randomUUID()}`

export const isWishId = (value: string): boolean => WISH_ID.test(value)
