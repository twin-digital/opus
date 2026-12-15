// @vitest-environment node
/// <reference types="node" />
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { checkViewOnDisk } from '@thrashplay/wishem-agent/check/view-test-support'
import { builtInDefinitions } from '@thrashplay/wishem-image-pipeline'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { describe, expect, it } from 'vitest'

const TIMEOUT = 60_000
const UI = '@thrashplay/wishem-ui'

describe('the view of the stage type Generate', () => {
  it(
    'passes the check of a project view, with its helper file',
    async () => {
      const folder = join(stagesFolder, 'views')
      const result = await checkViewOnDisk({
        kind: 'view',
        name: 'Generate',
        code: await readFile(join(folder, 'Generate.tsx'), 'utf8'),
        sidecar: await readFile(join(folder, 'Generate.view.json'), 'utf8'),
        definitions: builtInDefinitions,
        folder,
        root: folder,
        others: [],
        viewPackages: { [UI]: dirname(createRequire(import.meta.url).resolve(`${UI}/package.json`)) },
      })
      expect(result.problems).toEqual([])
      expect(result.types).toContain('prompt')
    },
    TIMEOUT,
  )
})
