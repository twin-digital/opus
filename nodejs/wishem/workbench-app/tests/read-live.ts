import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const WAIT_MS = 5_000

/**
 * Reads a file that a running workbench rewrites with the commit step.
 * The commit step moves the file aside before it links the new file.
 * A read in that short window finds no file, so the read retries on `ENOENT` for a few seconds.
 */
export const readLive = async (path: string): Promise<string> => {
  let content = ''
  await expect
    .poll(
      async () => {
        try {
          content = await readFile(path, 'utf8')
          return 'read'
        } catch (error) {
          return (error as NodeJS.ErrnoException).code
        }
      },
      { timeout: WAIT_MS, intervals: [20] },
    )
    .toBe('read')
  return content
}
