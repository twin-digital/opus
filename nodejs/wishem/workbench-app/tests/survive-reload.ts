const RELOADED = /Execution context was destroyed|Frame was detached|Cannot find context with specified id/

/**
 * Runs a read of a page for a poll.
 * A load of the page can destroy the context of the read. The read then gives `undefined`, and the poll reads again.
 * Each other error passes.
 */
export const surviveReload = async <T>(read: () => Promise<T>): Promise<T | undefined> => {
  try {
    return await read()
  } catch (error) {
    if (error instanceof Error && RELOADED.test(error.message)) {
      return undefined
    }
    throw error
  }
}
