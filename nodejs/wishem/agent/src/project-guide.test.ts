import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { PROJECT_GUIDE_FILE } from './project-guide.js'

describe('PROJECT_GUIDE_FILE', () => {
  it('names project-guide/PROJECT-GUIDE.md of the package', () => {
    const packageFolder = fileURLToPath(new URL('..', import.meta.url))
    expect(PROJECT_GUIDE_FILE).toBe(join(packageFolder, 'project-guide', 'PROJECT-GUIDE.md'))
    expect(basename(dirname(PROJECT_GUIDE_FILE))).toBe('project-guide')
  })

  it('is the path of a file that exists', () => {
    expect(existsSync(PROJECT_GUIDE_FILE)).toBe(true)
  })
})
