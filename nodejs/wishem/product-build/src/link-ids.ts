/**
 * The prefix of the IDs of the subsystems that the product page opens.
 */
export const PAGE_PREFIX = 'product-page'

/**
 * The suffix of the ID of the output subsystem of a page.
 */
export const PAGE_VIEW_SUFFIX = '-view'

/**
 * The suffix of the ID of the input subsystem of a page.
 */
export const PAGE_INPUT_SUFFIX = '-input'

/**
 * The ID of the output subsystem of a page: the prefix, 16 hexadecimal digits, and the view suffix.
 */
export const PAGE_VIEW_ID = /^product-page-[0-9a-f]{16}-view$/

/**
 * The ID of the input subsystem that the product process uses to pause the time.
 */
export const PROCESS_INPUT_ID = 'product-process'
