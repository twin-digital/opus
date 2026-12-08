import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'

const folder = mkdtempSync(join(tmpdir(), 'wishem-test-secrets-'))
process.env.WISHEM_SECRETS_FILE = join(folder, 'secrets.json')

afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})
