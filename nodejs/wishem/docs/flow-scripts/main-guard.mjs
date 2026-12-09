import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Returns true when the module with the URL `metaUrl` is the script that Node started, also through a symlink. */
export const isMain = (metaUrl, argv1 = process.argv[1]) => {
  if (argv1 === undefined || argv1 === '') return false
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(metaUrl))
  } catch {
    return false
  }
}
