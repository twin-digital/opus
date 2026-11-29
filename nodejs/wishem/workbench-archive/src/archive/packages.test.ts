import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LAUNCHER_PACKAGES, readManifest } from './packages.js'

describe('LAUNCHER_PACKAGES', () => {
  it('each launcher package is in the dependencies of package.json', async () => {
    const manifest = await readManifest(fileURLToPath(new URL('../..', import.meta.url)))
    const missing = LAUNCHER_PACKAGES.filter((name) => manifest.dependencies?.[name] !== 'workspace:*')
    expect(missing, `not in the dependencies of package.json: ${missing.join(', ')}`).toEqual([])
  })
})
