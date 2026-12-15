import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { builtInDefinitions } from '@thrashplay/wishem-image-pipeline'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { describe, expect, it } from 'vitest'
import { checkViewOnDisk } from './view-test-support.js'

const TIMEOUT = 60_000
const UI = '@thrashplay/wishem-ui'

describe('the views of the stage types of Wishem', () => {
  it.each([
    ['Asset', 'asset'],
    ['File', 'file'],
  ])(
    'pass the check of a project view: %s',
    async (name, prop) => {
      const folder = join(stagesFolder, 'views')
      const result = await checkViewOnDisk({
        kind: 'view',
        name,
        code: await readFile(join(folder, `${name}.tsx`), 'utf8'),
        sidecar: await readFile(join(folder, `${name}.view.json`), 'utf8'),
        definitions: builtInDefinitions,
        folder,
        root: folder,
        others: [],
        viewPackages: { [UI]: dirname(createRequire(import.meta.url).resolve(`${UI}/package.json`)) },
      })
      expect(result.problems).toEqual([])
      expect(result.types).toContain(prop)
    },
    TIMEOUT,
  )
})
