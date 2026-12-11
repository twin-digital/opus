// The global setup writes the archive once for each run and passes its path in an env variable.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { test } from 'node:test'
import { ARCHIVE_ENV, globalSetup, globalTeardown } from './global-setup.ts'

// Measured: one write takes 2 s. The limit is the limit of one write.
const SETUP_MS = 270_000

await test(
  'the global setup writes one archive, and the teardown removes it',
  { timeout: SETUP_MS + 30_000 },
  async () => {
    const before = process.env[ARCHIVE_ENV]
    delete process.env.WISHEM_TEST_ARCHIVE
    try {
      await globalSetup()
      const archive = String(process.env.WISHEM_TEST_ARCHIVE)
      assert.ok(archive.endsWith('.tgz'), `${ARCHIVE_ENV} holds the path of a tgz`)
      assert.ok(existsSync(archive), 'the archive exists')
      await globalTeardown()
      assert.equal(existsSync(dirname(archive)), false, 'the teardown removes the folder of the archive')
    } finally {
      if (before === undefined) {
        delete process.env.WISHEM_TEST_ARCHIVE
      } else {
        process.env[ARCHIVE_ENV] = before
      }
    }
  },
)
