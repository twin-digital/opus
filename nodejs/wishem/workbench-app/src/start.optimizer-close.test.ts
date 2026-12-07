// @vitest-environment node
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { startWorkbench } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')

const WATCH_MS = 1_500
const POLL_MS = 25

describe('the close of the workbench with a running dependency optimizer', { timeout: 60_000 }, () => {
  let folder = ''

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('leaves no write in the cache folder after the close', async () => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-optimizer-close-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    const workbench = await startWorkbench({
      model: join(folder, 'model'),
      noScripts: true,
      port: 0,
      hubPort: 0,
      viewTypes: false,
      cacheDir: join(folder, 'cache'),
      secretsFile: join(folder, 'secrets.json'),
      log: () => undefined,
      plugins: [
        {
          name: 'optimize-at-start',
          config: () => ({
            optimizeDeps: { include: ['react', 'react-dom', 'react-markdown', 'remark-breaks'], force: true },
          }),
        },
      ],
    })
    await fetch(workbench.pageUrl).catch(() => undefined)
    // Close while the optimizer run is in progress.
    const cache = join(folder, 'cache')
    const started = Date.now() + 20_000
    while (Date.now() < started && !(existsSync(cache) && readdirSync(cache).some((name) => name.startsWith('deps')))) {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    await workbench.close()
    rmSync(folder, { recursive: true, force: true })
    // The optimizer must not recreate the removed folder.
    const end = Date.now() + WATCH_MS
    while (Date.now() < end && !existsSync(folder)) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    }
    expect(existsSync(folder)).toBe(false)
  })
})
