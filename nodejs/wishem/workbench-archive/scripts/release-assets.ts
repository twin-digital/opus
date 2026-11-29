// Writes the files of the release: the workbench archive and the sample product build.
// Usage: node release-assets.ts
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { WorkbenchArchiveError, writeWorkbenchArchive } from '../dist/index.js'

const PACKAGE = resolve(import.meta.dirname, '..')
const MODULES = join(PACKAGE, 'node_modules', '@thrashplay')
const OUT = join(PACKAGE, '.release-assets')

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>

const { version } = readJson(join(PACKAGE, 'package.json')) as { version: string }

const fail = (message: string): never => {
  console.error(message)
  process.exit(1)
}

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT)

try {
  await writeWorkbenchArchive({ version, out: OUT, log: console.log })
} catch (error) {
  if (error instanceof WorkbenchArchiveError) {
    fail(error.message)
  }
  throw error
}

const bin = (readJson(join(MODULES, 'wishem-command', 'package.json')).bin as Record<string, string>).wishem
const sample = realpathSync(join(MODULES, 'wishem-sample-product'))
const tmp = mkdtempSync(join(tmpdir(), 'wishem-release-assets-'))
try {
  const built = spawnSync(
    process.execPath,
    [
      join(MODULES, 'wishem-command', bin),
      'build',
      '--product',
      join(sample, 'model'),
      '--product-scripts',
      join(sample, 'scripts'),
      '--product-views',
      join(sample, 'views', 'react'),
      '--name',
      'sample-product',
      '--step-ms',
      '500',
      '--out',
      join(tmp, 'sample-product'),
    ],
    { stdio: 'inherit' },
  )
  if (built.status !== 0) {
    fail('wishem: the build of the sample product failed')
  }
  copyFileSync(join(tmp, 'sample-product.tar.gz'), join(OUT, 'sample-product.tar.gz'))
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log(`wishem: release assets at ${OUT}: wishem-workbench-${version}.tgz, sample-product.tar.gz`)
