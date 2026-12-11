// Usage: node scripts/fresh-copy.ts [<folder>]. Copies the project to a new folder and prints the path of the folder.
import { freshCopy } from '../src/project.ts'

const [target, ...rest] = process.argv.slice(2)
if (rest.length > 0) {
  console.error('usage: node scripts/fresh-copy.ts [<folder>]')
  process.exit(2)
}
try {
  console.log(await freshCopy(target))
} catch (error) {
  console.error(`fresh-copy: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
