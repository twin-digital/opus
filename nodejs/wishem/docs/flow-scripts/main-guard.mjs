import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Name of a folder of a copy that refresh-flow-main.mjs made. */
export const STAMP_NAME = /^flow-main-\d{8}T\d{15}Z$/
/** Folder in a copy with one file for each process that runs from it. The name of the file is the process ID. */
export const HELD = '.held'

// Keeps the copy that holds `file` until this process ends.
const hold = (file) => {
  let dir = dirname(file)
  while (!STAMP_NAME.test(basename(dir))) {
    if (dirname(dir) === dir) return
    dir = dirname(dir)
  }
  const mark = join(dir, HELD, String(process.pid))
  try {
    mkdirSync(dirname(mark), { recursive: true })
    writeFileSync(mark, '')
    process.once('exit', () => rmSync(mark, { force: true }))
  } catch {
    // A copy that is not writable has no hold.
  }
}

/** Returns true when the module with the URL `metaUrl` is the script that Node started, also through a symlink. */
export const isMain = (metaUrl, argv1 = process.argv[1]) => {
  if (argv1 === undefined || argv1 === '') return false
  try {
    const file = realpathSync(argv1)
    if (file !== realpathSync(fileURLToPath(metaUrl))) return false
    hold(file)
    return true
  } catch {
    return false
  }
}
