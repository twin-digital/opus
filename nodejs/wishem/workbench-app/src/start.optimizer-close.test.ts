// @vitest-environment node
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startWorkbench, type WorkbenchOptions } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')

const WATCH_MS = 1_500
const POLL_MS = 25

describe('the close of the workbench with a running dependency optimizer', { timeout: 60_000 }, () => {
  let folder = ''

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-optimizer-close-'))
  })

  const start = (plugins: NonNullable<WorkbenchOptions['plugins']> = []) => {
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    return startWorkbench({
      model: join(folder, 'model'),
      noScripts: true,
      port: 0,
      hubPort: 0,
      viewTypes: false,
      cacheDir: join(folder, 'cache'),
      secretsFile: join(folder, 'secrets.json'),
      log: () => undefined,
      plugins: [
        ...plugins,
        {
          name: 'optimize-at-start',
          config: () => ({
            optimizeDeps: { include: ['react', 'react-dom', 'react-markdown', 'remark-breaks'], force: true },
          }),
        },
      ],
    })
  }

  const expectNoWriteAfterRemove = async () => {
    rmSync(folder, { recursive: true, force: true })
    // The optimizer must not recreate the removed folder.
    const end = Date.now() + WATCH_MS
    while (Date.now() < end && !existsSync(folder)) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    }
    expect(existsSync(folder)).toBe(false)
  }

  it('leaves no write after a close during the dependency scan', async () => {
    let scan: Promise<unknown> | undefined
    const slowScan = {
      name: 'slow-scan',
      enforce: 'pre' as const,
      resolveId: async (_id: string, _importer: string | undefined, options: object) => {
        if ('scan' in options && options.scan === true && 'isEntry' in options && options.isEntry === false) {
          await (scan ??= new Promise((resolve) => setTimeout(resolve, 1_000)))
        }
      },
    }
    const workbench = await start([slowScan])
    const limit = Date.now() + 20_000
    while (Date.now() < limit && scan === undefined) {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    expect(scan).toBeDefined()
    await workbench.close()
    await expectNoWriteAfterRemove()
  })

  it('leaves no write after a close during the dependency bundle', async () => {
    const workbench = await start()
    await fetch(workbench.pageUrl).catch(() => undefined)
    const cache = join(folder, 'cache')
    const limit = Date.now() + 20_000
    while (Date.now() < limit && !(existsSync(cache) && readdirSync(cache).some((name) => name.startsWith('deps')))) {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    await workbench.close()
    await expectNoWriteAfterRemove()
  })

  it('does not wait for a folder that an earlier process left', async () => {
    mkdirSync(join(folder, 'cache', 'deps_temp_leftover'), { recursive: true })
    const workbench = await start()
    const began = Date.now()
    await workbench.close()
    expect(Date.now() - began).toBeLessThan(10_000)
  })
})
