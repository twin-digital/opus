// The limit of the archive writer: one value for each test, with room for a busy disk on CI.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import * as support from './support.ts'

// The estimate of the longest write on CI, while Docker pulled and built images on the same runner (cut at 60 s).
const CI_WRITE_MS = 86_000

await test('the writer limit is at least 3 times the longest write on CI', () => {
  const { WRITE_MS } = support as { WRITE_MS?: number }
  assert.ok(WRITE_MS !== undefined && WRITE_MS >= 3 * CI_WRITE_MS, `WRITE_MS is ${String(WRITE_MS)}`)
})

await test('no test file sets its own writer limit', async () => {
  const names = (await readdir(import.meta.dirname)).filter((name) => name.endsWith('.test.ts'))
  const own: string[] = []
  for (const name of names) {
    if (/^const WRITE_MS\b/m.test(await readFile(join(import.meta.dirname, name), 'utf8'))) {
      own.push(name)
    }
  }
  assert.deepEqual(own, [])
})
