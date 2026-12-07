// @vitest-environment node
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startWorkbench } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')

describe('the Vite cache folder of a test file', () => {
  let folder = ''

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-cache-dir-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('is a folder of the test file, not the shared cache of the package', { timeout: 60_000 }, async () => {
    const cacheDir = process.env.WISHEM_VITE_CACHE_DIR
    expect(cacheDir).toBeDefined()
    expect(cacheDir).not.toContain('node_modules')

    const model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    const views = join(folder, 'views')
    mkdirSync(views)
    const workbench = await startWorkbench({
      model,
      views,
      port: 0,
      hubPort: 0,
      viewTypes: false,
      log: () => undefined,
    })
    try {
      const page = await (await fetch(workbench.pageUrl)).text()
      const entry = /<script type="module" src="([^"]+)"/.exec(page)?.[1]
      expect((await fetch(new URL(entry as string, workbench.pageUrl))).status).toBe(200)
      const metadata = join(cacheDir as string, 'deps', '_metadata.json')
      await new Promise<void>((resolve, reject) => {
        const limit = Date.now() + 30_000
        const check = () => {
          if (existsSync(metadata)) {
            resolve()
          } else if (Date.now() > limit) {
            reject(new Error(`no optimized dependencies in ${cacheDir as string}`))
          } else {
            setTimeout(check, 100)
          }
        }
        check()
      })
    } finally {
      await workbench.close()
    }
  })
})
