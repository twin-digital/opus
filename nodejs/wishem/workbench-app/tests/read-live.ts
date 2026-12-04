import { readFile } from 'node:fs/promises'

const WAIT_MS = 5_000

/**
 * Reads a file that a running workbench rewrites with the commit step.
 * The commit step moves the file aside before it links the new file.
 * A read in that short window finds no file, so the read retries on `ENOENT` for a few seconds.
 */
export const readLive = async (path: string): Promise<string> => {
  const deadline = Date.now() + WAIT_MS
  for (;;) {
    try {
      return await readFile(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || Date.now() > deadline) {
        throw error
      }
      await new Promise((done) => setTimeout(done, 20))
    }
  }
}
