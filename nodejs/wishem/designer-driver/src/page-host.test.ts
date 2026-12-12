import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultLauncher } from './page-host.js'

describe('defaultLauncher', () => {
  it('is the file bin/wishem.js of the workbench archive package', () => {
    const launcher = defaultLauncher()
    expect(launcher).toMatch(/workbench-archive\/bin\/wishem\.js$/)
    expect(existsSync(launcher)).toBe(true)
  })
})
