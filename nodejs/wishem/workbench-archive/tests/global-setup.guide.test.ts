// The global setup writes the archive once for each run and passes its path in an env variable.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { test } from 'node:test'
import { ARCHIVE_ENV, globalSetup, globalTeardown } from './global-setup.ts'
import { cleanup, installWorkbench } from './support.ts'

// Measured: one write takes 2 s. The limit is the limit of one write.
const SETUP_MS = 270_000

await test(
  'the global setup writes one archive, and the teardown removes it',
  { timeout: SETUP_MS + 30_000 },
  async () => {
    const before = process.env[ARCHIVE_ENV]
    Reflect.deleteProperty(process.env, ARCHIVE_ENV)
    try {
      await globalSetup()
      const archive = String(process.env[ARCHIVE_ENV])
      assert.ok(archive.endsWith('.tgz'), `${ARCHIVE_ENV} holds the path of a tgz`)
      assert.ok(existsSync(archive), 'the archive exists')
      await globalTeardown()
      assert.equal(existsSync(dirname(archive)), false, 'the teardown removes the folder of the archive')
    } finally {
      if (before === undefined) {
        Reflect.deleteProperty(process.env, ARCHIVE_ENV)
      } else {
        process.env[ARCHIVE_ENV] = before
      }
    }
  },
)

await test('installWorkbench installs the archive of the variable and writes none', { timeout: 60_000 }, async () => {
  const before = process.env[ARCHIVE_ENV]
  const lines: string[] = []
  process.env[ARCHIVE_ENV] = '/nonexistent/wishem-archive-from-the-variable.tgz'
  try {
    await assert.rejects(
      installWorkbench({ diagnostic: (line) => lines.push(line) }, 30_000),
      (error: Error) =>
        error.message.includes('The install failed') && error.message.includes('wishem-archive-from-the-variable'),
    )
    assert.deepEqual(lines, [], 'the writer did not run')
  } finally {
    if (before === undefined) {
      Reflect.deleteProperty(process.env, ARCHIVE_ENV)
    } else {
      process.env[ARCHIVE_ENV] = before
    }
    await cleanup()
  }
})
