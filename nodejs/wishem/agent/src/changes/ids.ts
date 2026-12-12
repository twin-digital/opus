/**
 * The ID of the model subsystem `changes`.
 */
export const CHANGES_ID = 'changes'

/**
 * The source of the inputs `changes/report`.
 */
export const CHANGE_RUNNER_ID = 'change-runner'

const PAGE_SOURCE = /^page-[0-9a-f]{16}-input$/

/**
 * True for the source of the inputs of one page.
 */
export const isPageSource = (value: string): boolean => PAGE_SOURCE.test(value)
