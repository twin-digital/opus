/**
 * Usage: `node scripts/fresh-copy.ts [<folder>] [--art <folder>]`. Copies the project to a new folder and prints the
 * path. With `--art`, each PNG file of the art folder replaces the art of its slot in the copy.
 */
import { freshCopy } from '../src/project.ts'

const usage = (): never => {
  console.error('usage: node scripts/fresh-copy.ts [<folder>] [--art <folder>]')
  return process.exit(2)
}

const words = process.argv.slice(2)
const at = words.indexOf('--art')
const art = at < 0 ? undefined : words[at + 1]
const rest = at < 0 ? words : [...words.slice(0, at), ...words.slice(at + 2)]
if ((at >= 0 && art === undefined) || rest.length > 1) {
  usage()
}
try {
  console.log(await freshCopy(rest[0], undefined, art))
} catch (error) {
  console.error(`fresh-copy: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
