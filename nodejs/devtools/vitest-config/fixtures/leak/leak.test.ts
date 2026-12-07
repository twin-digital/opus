import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { it } from 'vitest'

it('leaves a folder in the temporary folder', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'leaked-by-fixture-'))
  writeFileSync(process.env.LEAK_FILE ?? '', dir)
})
