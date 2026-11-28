// Writes the workbench archive.
// Usage: node write-archive.ts --out <folder> [--version <version>]
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { WorkbenchArchiveError, writeWorkbenchArchive } from '../dist/index.js'

const USAGE = 'usage: write-archive.ts --out <folder> [--version <version>]'

const { values } = parseArgs({ options: { out: { type: 'string' }, version: { type: 'string' } } })
if (values.out === undefined) {
  console.error(USAGE)
  process.exit(2)
}
const version =
  values.version ??
  (JSON.parse(readFileSync(resolve(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string }).version

try {
  await writeWorkbenchArchive({ version, out: resolve(values.out), log: console.log })
} catch (error) {
  if (error instanceof WorkbenchArchiveError) {
    console.error(error.message)
    process.exit(error.reason === 'version' ? 2 : 1)
  }
  throw error
}
