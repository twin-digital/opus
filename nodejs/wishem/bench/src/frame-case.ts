import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { loadavg, tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser } from '@playwright/test'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import type { Model } from '@thrashplay/wishem-core'
import type { UpdatePart } from '@thrashplay/wishem-update'
import react from '@vitejs/plugin-react'
import { build, createServer, defaultClientConditions, preview, type InlineConfig } from 'vite'
import { startBenchConstruct } from './construct.ts'
import { frameSamples } from './page/check-commit.ts'
import { countsOf, environment, runStamp, type ResultFile } from './results.ts'

/**
 * `production`: a build of the page. `development`: the page of the development server.
 */
export type FrameMode = 'production' | 'development'

export interface FrameCaseOptions {
  /**
   * The length of a tick in milliseconds.
   */
  stepMs: number
  mode: FrameMode
  /**
   * The endpoint of the browser server (`WISHEM_BROWSER_WS_ENDPOINT`).
   */
  endpoint: string
  /**
   * The measured ticks. Default 1000.
   */
  ticks?: number
  /**
   * The ticks before the measured ticks. Default 100.
   */
  discard?: number
}

export interface FrameCase {
  readonly result: ResultFile
  /**
   * The elements of the page before the first tick.
   */
  readonly drawn: { readonly tiles: number; readonly movers: number }
  /**
   * True for the development page.
   */
  readonly dev: boolean
}

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url))
const ADDRESS = '127.0.0.1'
/**
 * The limit of the start of the page. A start takes about 10 s at most.
 */
const START_MS = 60_000
const POLL_MS = 250

interface PageServer {
  readonly url: string
  close(): Promise<void>
}

const addressOf = (server: { address(): unknown } | null): string =>
  `http://${ADDRESS}:${String((server?.address() as AddressInfo).port)}/`

const servePage = async (mode: FrameMode, outDir: string): Promise<PageServer> => {
  const config: InlineConfig = {
    root: PACKAGE_DIR,
    configFile: false,
    mode,
    logLevel: 'warn',
    plugins: [react()],
    resolve: { conditions: ['source', ...defaultClientConditions] },
  }
  const listen = { host: ADDRESS, port: 0, strictPort: true }
  if (mode === 'production') {
    await build({ ...config, build: { outDir, emptyOutDir: true } })
    const server = await preview({ ...config, build: { outDir }, preview: listen })
    return { url: addressOf(server.httpServer), close: () => server.close() }
  }
  const server = await createServer({
    ...config,
    server: { ...listen, ws: false },
    // With no WebSocket, the page cannot reload for a dependency that the server finds late.
    optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-dev-runtime'] },
  })
  try {
    await server.listen()
  } catch (error) {
    await server.close()
    throw error
  }
  return { url: addressOf(server.httpServer), close: () => server.close() }
}

/**
 * Opens the page, runs the clock of the construct, and reads the measurements of the page.
 */
const measurePage = async (
  browser: Browser,
  pageUrl: string,
  construct: ProductConstruct,
  { stepMs, ticks, discard }: Required<Pick<FrameCaseOptions, 'stepMs' | 'ticks' | 'discard'>>,
  deadline: number,
) => {
  const remaining = () => Math.max(1, deadline - Date.now())
  const context = await browser.newContext({ viewport: { width: 640, height: 320 } })
  const page = await context.newPage()
  const faults: string[] = []
  page.on('pageerror', (error) => faults.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      faults.push(message.text())
    }
  })
  const input = construct.hub.attach({ id: 'bench-input', kind: 'input' })
  // The components that each tick wrote.
  const written = new Map<number, readonly string[]>()
  input.subscribe((event) => {
    if (event.type === 'applied' && event.input.type === 'time/advance') {
      const { writes } = construct.hub.read().update as UpdatePart
      written.set(
        event.input.seq,
        writes.map(({ payload }) => payload.component),
      )
    }
  })
  const setRunning = async (running: boolean) => {
    const result = await input.submit(timeInputs.setRunning(running))
    if (!result.ok) {
      throw new Error(`The hub refused the clock: ${result.reason}.`)
    }
  }
  try {
    await page.goto(`${pageUrl}?link=${encodeURIComponent(construct.linkUrl)}`, { timeout: remaining() })
    await page.waitForFunction(
      () => document.querySelector('[data-tile]') !== null && document.querySelector('[data-mover]') !== null,
      undefined,
      { timeout: remaining(), polling: POLL_MS },
    )
    const drawn = await page.evaluate(() => ({
      tiles: document.querySelectorAll('[data-tile]').length,
      movers: document.querySelectorAll('[data-mover]').length,
    }))
    await setRunning(true)
    // A poll at an interval: a poll at each frame adds work to the page.
    await page.waitForFunction((count) => (window.__wishemBench?.arrivals.length ?? 0) >= count, discard + ticks, {
      timeout: 3 * (discard + ticks) * stepMs + 30_000,
      polling: POLL_MS,
    })
    await setRunning(false)
    const data = await page.evaluate(() => window.__wishemBench)
    if (data === undefined) {
      throw new Error('The page holds no measurement.')
    }
    return { data, drawn, written }
  } catch (error) {
    throw new Error([(error as Error).message, ...faults].join('\n'), { cause: error })
  } finally {
    await context.close()
  }
}

/**
 * Measures the time from the message of a tick to the end of the React commit that draws it. Opens no window, and
 * closes the browser connection, the page server, and the construct.
 */
export const runFrameCase = async ({
  stepMs,
  mode,
  endpoint,
  ticks = 1000,
  discard = 100,
}: FrameCaseOptions): Promise<FrameCase> => {
  const loadAverage = loadavg()
  const nodeEnv = process.env.NODE_ENV
  // Vite keeps a value that is set. A build sets it, and the next development page would get the production React.
  process.env.NODE_ENV = mode
  const outDir = await mkdtemp(path.join(tmpdir(), 'wishem-bench-page-'))
  let construct: ProductConstruct | undefined
  let server: PageServer | undefined
  let browser: Browser | undefined
  try {
    construct = await startBenchConstruct({ stepMs, running: false })
    const deadline = Date.now() + START_MS
    server = await servePage(mode, outDir)
    browser = await chromium.connect(endpoint, { exposeNetwork: '<loopback>', timeout: START_MS })
    const options = { stepMs, ticks, discard }
    const { data, drawn, written } = await measurePage(browser, server.url, construct, options, deadline)
    const { seqs, samples, notValid } = frameSamples(data, discard, ticks)
    const moved = new Set(seqs.flatMap((seq) => written.get(seq) ?? []))
    return {
      result: {
        kind: 'frame',
        mode,
        stepMs,
        counts: countsOf(construct.hub.read().store as Model, moved.size),
        samples: { main: samples, second: [] },
        notValid,
        environment: { ...environment(), browser: `Chromium ${browser.version()}` },
        loadAverage,
        ...runStamp(),
      },
      drawn,
      dev: data.dev,
    }
  } finally {
    await browser?.close()
    await server?.close()
    await construct?.close()
    await rm(outDir, { recursive: true, force: true })
    if (nodeEnv === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = nodeEnv
    }
  }
}
