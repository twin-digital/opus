import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { copyPackage } from './copy-rules.js'
import { collectPackages, LAUNCHER_PACKAGES, readManifest } from './packages.js'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

describe('LAUNCHER_PACKAGES', () => {
  it('each launcher package is in the dependencies of package.json', async () => {
    const manifest = await readManifest(ROOT)
    const missing = LAUNCHER_PACKAGES.filter((name) => manifest.dependencies?.[name] !== 'workspace:*')
    expect(missing, `not in the dependencies of package.json: ${missing.join(', ')}`).toEqual([])
  })
})

describe('the Windows export in the archive', () => {
  const windowsExport = async () =>
    (await collectPackages(ROOT, LAUNCHER_PACKAGES)).find((entry) => entry.name === '@thrashplay/wishem-windows-export')

  it('is in the closure of the launcher packages', async () => {
    expect(await windowsExport()).toBeDefined()
  })

  it('has the files of the game window in its copy', async () => {
    const entry = await windowsExport()
    if (entry === undefined) {
      throw new Error('the closure has no windows-export')
    }
    const to = await mkdtemp(join(tmpdir(), 'wishem-packages-'))
    try {
      await copyPackage(entry, to)

      expect((await readdir(join(to, 'shell'))).sort()).toEqual(['launch.mjs', 'main.cjs', 'shell.cjs'])
    } finally {
      await rm(to, { recursive: true, force: true })
    }
  })
})
