import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { WishTimes } from '@thrashplay/wishem-agent'

/**
 * The most record files that the folder `.wishem/wish-times` keeps.
 */
export const MAX_WISH_TIME_FILES = 200

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Removes the oldest record files by modification time above `MAX_WISH_TIME_FILES`. An error is ignored.
 */
const prune = async (directory: string): Promise<void> => {
  try {
    const names = (await readdir(directory)).filter((name) => name.endsWith('.json'))
    if (names.length <= MAX_WISH_TIME_FILES) {
      return
    }
    const files = await Promise.all(
      names.map(async (name) => ({ name, time: (await stat(join(directory, name))).mtimeMs })),
    )
    files.sort((a, b) => a.time - b.time)
    for (const { name } of files.slice(0, files.length - MAX_WISH_TIME_FILES)) {
      await rm(join(directory, name), { force: true })
    }
  } catch {
    // The next write prunes again.
  }
}

/**
 * Gives the function for the option `onTimes` of `attachAgent`. It writes `.wishem/wish-times/<wish>.json` of the
 * folder with a temporary file and a rename, one write at a time, and prunes the folder. A failed write gives one line
 * and resolves.
 */
export const wishTimesWriter = (options: { folder: string; log: (line: string) => void }) => {
  const directory = join(options.folder, '.wishem', 'wish-times')
  let chain: Promise<void> = Promise.resolve()

  const write = async (times: WishTimes): Promise<void> => {
    const path = join(directory, `${times.wish}.json`)
    const temporary = `${path}.tmp`
    try {
      await mkdir(directory, { recursive: true })
      await writeFile(temporary, JSON.stringify(times, null, 2))
      await rename(temporary, path)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      options.log(`wishem: .wishem/wish-times/${times.wish}.json cannot be written: ${messageOf(error)}`)
      return
    }
    await prune(directory)
  }

  return (times: WishTimes): Promise<void> => {
    chain = chain.then(() => write(times))
    return chain
  }
}
