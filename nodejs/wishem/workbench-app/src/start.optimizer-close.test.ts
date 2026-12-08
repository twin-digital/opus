// @vitest-environment node
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import type * as NodeFs from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StartError, startWorkbench, type WorkbenchOptions } from '../scripts/start.js'

const listing = vi.hoisted(() => ({ onRunningFolder: undefined as (() => void) | undefined }))

// Reports each folder listing that shows a running optimizer.
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof NodeFs>()
  const readdirSync = (...args: Parameters<typeof fs.readdirSync>) => {
    const names: unknown[] = fs.readdirSync(...args)
    if (names.some((name) => typeof name === 'string' && name.startsWith('deps_temp'))) {
      listing.onRunningFolder?.()
    }
    return names
  }
  return { ...fs, default: fs, readdirSync }
})

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')

const WATCH_MS = 1_500
const POLL_MS = 25
const EVENT_LIMIT_MS = 20_000

const event = () => {
  let fire: () => void = () => undefined
  const fired = new Promise<void>((resolve) => {
    fire = resolve
  })
  return { fire, fired }
}

/**
 * The name of the event that comes first, or `limit`.
 */
const first = async (events: Record<string, Promise<unknown>>) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<string>((resolve) => {
    timer = setTimeout(resolve, EVENT_LIMIT_MS, 'limit')
  })
  const named = Object.entries(events).map(([name, fired]) => fired.then(() => name))
  return Promise.race([...named, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * Holds the bundle of the optimizer before its write, until `release`.
 */
const holdBundle = () => {
  const released = event()
  const written = event()
  const plugin = {
    name: 'hold-bundle',
    config: () => ({
      optimizeDeps: {
        rolldownOptions: {
          plugins: [{ name: 'hold', renderStart: () => released.fired, writeBundle: written.fire }],
        },
      },
    }),
  }
  return { plugin, release: released.fire, written: written.fired }
}

/**
 * Resolves when a folder listing shows a running optimizer.
 */
const optimizerWait = () => {
  const waiting = event()
  listing.onRunningFolder = waiting.fire
  return waiting.fired
}

describe('the close of the workbench with a running dependency optimizer', { timeout: 60_000 }, () => {
  let folder = ''

  afterEach(() => {
    listing.onRunningFolder = undefined
    rmSync(folder, { recursive: true, force: true })
  })

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-optimizer-close-'))
  })

  const start = (plugins: NonNullable<WorkbenchOptions['plugins']> = [], port = 0) => {
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    return startWorkbench({
      model: join(folder, 'model'),
      noScripts: true,
      port,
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
    const end = Date.now() + WATCH_MS
    while (Date.now() < end && !existsSync(folder)) {
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the folder must not come back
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
          // eslint-disable-next-line wishem/no-fixed-wait -- a slow scan, so that the close comes during it
          await (scan ??= new Promise((resolve) => setTimeout(resolve, 1_000)))
        }
      },
    }
    const workbench = await start([slowScan])
    // The assertion of the result reports a passed time limit.
    await vi
      .waitFor(
        () => {
          if (scan === undefined) {
            throw new Error('not yet')
          }
        },
        { timeout: 20_000, interval: 5 },
      )
      .catch(() => undefined)
    expect(scan).toBeDefined()
    await workbench.close()
    await expectNoWriteAfterRemove()
  })

  it('leaves no write after a close during the dependency bundle', async () => {
    const workbench = await start()
    await fetch(workbench.pageUrl).catch(() => undefined)
    const cache = join(folder, 'cache')
    // The assertion of the result reports a passed time limit.
    await vi
      .waitFor(
        () => {
          if (!(existsSync(cache) && readdirSync(cache).some((name) => name.startsWith('deps')))) {
            throw new Error('not yet')
          }
        },
        { timeout: 20_000, interval: 5 },
      )
      .catch(() => undefined)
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

  it('waits for the optimizer when the start fails', async () => {
    const busy = createServer()
    await new Promise<void>((resolve) => busy.listen(0, '127.0.0.1', resolve))
    const bundle = holdBundle()
    const waiting = optimizerWait()
    const outcome = start([bundle.plugin], (busy.address() as AddressInfo).port).then(
      (workbench) => workbench.close(),
      (error: unknown) => error,
    )
    try {
      expect(await first({ waiting, ended: outcome })).toBe('waiting')
    } finally {
      bundle.release()
      await first({ written: bundle.written })
      await outcome
      busy.close()
    }
    expect(await outcome).toBeInstanceOf(StartError)
    await expectNoWriteAfterRemove()
  })

  it('leaves no write after a request that arrives during the close', async () => {
    const bundle = holdBundle()
    const lateImport = {
      name: 'late-import',
      resolveId: (id: string) => (id === '/late-import' ? id : undefined),
      load: (id: string) => (id === '/late-import' ? "import 'react-dom/server'" : undefined),
    }
    const workbench = await start([bundle.plugin, lateImport])
    const waiting = optimizerWait()
    const closing = workbench.close()
    try {
      expect(await first({ waiting, closed: closing })).toBe('waiting')
      const response = await fetch(new URL('late-import', workbench.pageUrl), {
        signal: AbortSignal.timeout(EVENT_LIMIT_MS),
      })
      expect(await response.text()).toContain('react-dom_server')
    } finally {
      bundle.release()
      await first({ written: bundle.written })
      await closing
    }
    await expectNoWriteAfterRemove()
  })
})
