/**
 * The most items that a list control shows when the designer has not asked for all of them.
 */
export const LIST_LIMIT = 8

export interface ShownItems<T> {
  /**
   * The items to draw, in the order of the value.
   */
  readonly shown: readonly T[]
  /**
   * The index in the value of the first shown item.
   */
  readonly first: number
  /**
   * True when the value holds more than LIST_LIMIT items.
   */
  readonly long: boolean
}

/**
 * The items that a list control draws: the last `LIST_LIMIT` items, or each item when `showAll` is true.
 * The value is in the order of generation, so the hidden items are the oldest.
 */
export const shownItems = <T>(items: readonly T[], showAll: boolean): ShownItems<T> => {
  const long = items.length > LIST_LIMIT
  const first = long && !showAll ? items.length - LIST_LIMIT : 0
  return { shown: first === 0 ? items : items.slice(first), first, long }
}
