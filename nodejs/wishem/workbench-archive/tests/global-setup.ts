// Global setup of the guide tests: writes the archive once and gives its path in `ARCHIVE_ENV`.
import { join } from 'node:path'
import { cleanup, PACKAGE, run, tempFolder, WRITE_MS } from './support.ts'

export const ARCHIVE_ENV = 'WISHEM_TEST_ARCHIVE' as const
export const ARCHIVE_VERSION = '0.1.0-test'

export const globalSetup = async (): Promise<void> => {
  const out = await tempFolder()
  const written = await run(
    'the writer of the global setup',
    process.execPath,
    [join(PACKAGE, 'scripts', 'write-archive.ts'), '--version', ARCHIVE_VERSION, '--out', out],
    WRITE_MS,
  )
  if (written.code !== 0) {
    throw new Error(`The writer failed:\n${written.lines.join('\n')}`)
  }
  process.env[ARCHIVE_ENV] = join(out, `wishem-workbench-${ARCHIVE_VERSION}.tgz`)
}

export const globalTeardown = async (): Promise<void> => {
  await cleanup()
}
