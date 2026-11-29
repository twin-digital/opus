// Writes the workbench archive.
// Usage: node write-archive.ts --out <folder> [--version <version>] [--entry <file>]
// `--entry` is for tests: the module of the archive writer.
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadArchive } from './not-built.ts'

const USAGE = 'usage: write-archive.ts --out <folder> [--version <version>]'
const DIST = resolve(import.meta.dirname, '..', 'dist', 'index.js')

const { values } = parseArgs({
  options: { out: { type: 'string' }, version: { type: 'string' }, entry: { type: 'string' } },
})
if (values.out === undefined) {
  console.error(USAGE)
  process.exit(2)
}
const version =
  values.version ??
  (JSON.parse(readFileSync(resolve(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string }).version

const { WorkbenchArchiveError, writeWorkbenchArchive } = await loadArchive(values.entry ?? DIST)

try {
  await writeWorkbenchArchive({ version, out: resolve(values.out), log: console.log })
} catch (error) {
  if (error instanceof WorkbenchArchiveError) {
    console.error(error.message)
    process.exit(error.reason === 'version' ? 2 : 1)
  }
  throw error
}
