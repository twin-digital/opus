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
import { within, withCleanup, type Defer } from './limits.ts'
import { drawnXCount, frameCommitSamples, frameSamples, motionSamples } from './page/check-commit.ts'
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
  /**
   * The ticks of `notValid` that did not reach the page.
   */
  readonly lost: number
  /**
   * `PageData.drawnBeforeProbe` of the whole run.
   */
  readonly drawnBeforeProbe: number
  /**
   * The distinct `x` values of the first mover that the page drew from the first to the last measured tick.
   */
  readonly drawnX: number
}

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url))
const ADDRESS = '127.0.0.1'
/**
 * The limit of the whole start: the construct, the page server, the browser, and the page. It takes 10 s at most.
 */
const START_MS = 60_000
/**
 * The limit of one call after the start, and of one cleanup step. Each takes less than 1 s.
 */
const CALL_MS = 10_000
/**
 * Lets a Playwright call report its own timeout first.
 */
const GRACE_MS = 1000
const POLL_MS = 250

const addressOf = (server: { address(): unknown } | null): string =>
  `http://${ADDRESS}:${String((server?.address() as AddressInfo).port)}/`

const servePage = async (mode: FrameMode, outDir: string, defer: Defer): Promise<string> => {
  const config: InlineConfig = {
    root: PACKAGE_DIR,
    configFile: false,
    mode,
    logLevel: 'warn',
    plugins: [react()],
    resolve: { conditions: ['source', ...defaultClientConditions] },
  }
  const listen = { host: ADDRESS, port: 0, strictPort: true }
  const closeLater = (server: { close(): Promise<void> }) => {
    defer('the close of the page server', () => server.close())
  }
  if (mode === 'production') {
    try {
      await build({ ...config, build: { outDir, emptyOutDir: true } })
    } finally {
      // A build that ends after the cleanup writes the folder again. This step then runs at once.
      defer('the removal of the built page', () => rm(outDir, { recursive: true, force: true }))
    }
    const server = await preview({ ...config, build: { outDir }, preview: listen })
    closeLater(server)
    return addressOf(server.httpServer)
  }
  const server = await createServer({
    ...config,
    server: { ...listen, ws: false },
    // With no WebSocket, the page cannot reload for a dependency that the server finds late.
    optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-dev-runtime'] },
  })
  closeLater(server)
  await server.listen()
  return addressOf(server.httpServer)
}

/**
 * Opens the page, runs the clock of the construct, and reads the measurements of the page.
 */
const measurePage = async (
  browser: Browser,
  pageUrl: string,
  construct: ProductConstruct,
  { stepMs, ticks, discard }: Required<Pick<FrameCaseOptions, 'stepMs' | 'ticks' | 'discard'>>,
  remaining: () => number,
  defer: Defer,
) => {
  const context = await within(
    'the new browser context',
    remaining(),
    browser.newContext({ viewport: { width: 640, height: 320 } }),
  )
  defer('the close of the browser context', () => context.close())
  const page = await within('the new page', remaining(), context.newPage())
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
      const writes = (construct.hub.read().update as UpdatePart).writes.filter((write) => write.type !== 'add-asset')
      written.set(
        event.input.seq,
        writes.map(({ payload }) => payload.component),
      )
    }
  })
  const setRunning = async (running: boolean) => {
    const result = await within('the input of the clock', CALL_MS, input.submit(timeInputs.setRunning(running)))
    if (!result.ok) {
      throw new Error(`The hub refused the clock: ${result.reason}.`)
    }
  }
  try {
    const url = `${pageUrl}?link=${encodeURIComponent(construct.linkUrl)}`
    await within('the load of the page', remaining() + GRACE_MS, page.goto(url, { timeout: remaining() }))
    await within(
      'the first drawing of the page',
      remaining() + GRACE_MS,
      page.waitForFunction(
        () => document.querySelector('[data-tile]') !== null && document.querySelector('[data-mover]') !== null,
        undefined,
        { timeout: remaining(), polling: POLL_MS },
      ),
    )
    const drawn = await within(
      'the count of the elements',
      remaining(),
      page.evaluate(() => ({
        tiles: document.querySelectorAll('[data-tile]').length,
        movers: document.querySelectorAll('[data-mover]').length,
      })),
    )
    await setRunning(true)
    const samplesMs = 3 * (discard + ticks) * stepMs + 30_000
    // A poll at an interval: a poll at each frame adds work to the page.
    await within(
      'the wait for the samples',
      samplesMs + GRACE_MS,
      page.waitForFunction((count) => (window.__wishemBench?.arrivals.length ?? 0) >= count, discard + ticks, {
        timeout: samplesMs,
        polling: POLL_MS,
      }),
    )
    await setRunning(false)
    const data = await within(
      'the read of the measurements',
      CALL_MS,
      page.evaluate(() => window.__wishemBench),
    )
    if (data === undefined) {
      throw new Error('The page holds no measurement.')
    }
    return { data, drawn, written }
  } catch (error) {
    throw new Error([(error as Error).message, ...faults].join('\n'), { cause: error })
  }
}

/**
 * Measures the tick commit, the frame commit, and the motion between two frames. Opens no window, and
 * closes the browser connection, the page server, and the construct.
 */
export const runFrameCase = ({
  stepMs,
  mode,
  endpoint,
  ticks = 1000,
  discard = 100,
}: FrameCaseOptions): Promise<FrameCase> =>
  withCleanup(CALL_MS, async (defer) => {
    const loadAverage = loadavg()
    const deadline = Date.now() + START_MS
    const remaining = () => Math.max(1, deadline - Date.now())
    const nodeEnv = process.env.NODE_ENV
    // Vite keeps a value that is set. A build sets it, and the next development page would get the production React.
    process.env.NODE_ENV = mode
    defer('the restore of NODE_ENV', () => {
      if (nodeEnv === undefined) {
        delete process.env.NODE_ENV
      } else {
        process.env.NODE_ENV = nodeEnv
      }
    })
    // Each resource defers its close when it exists, also when it comes after the limit of its wait.
    const outDir = await within(
      'the temporary folder',
      remaining(),
      mkdtemp(path.join(tmpdir(), 'wishem-bench-page-')).then((folder) => {
        defer('the removal of the temporary folder', () => rm(folder, { recursive: true, force: true }))
        return folder
      }),
    )
    const construct = await within(
      'the start of the construct',
      remaining(),
      startBenchConstruct({ stepMs, running: false, frame: true }).then((started) => {
        defer('the close of the construct', () => started.close())
        return started
      }),
    )
    const pageUrl = await within('the start of the page server', remaining(), servePage(mode, outDir, defer))
    const browser = await within(
      'the connection to the browser',
      remaining() + GRACE_MS,
      chromium.connect(endpoint, { exposeNetwork: '<loopback>', timeout: remaining() }).then((connected) => {
        defer('the close of the browser connection', () => connected.close())
        return connected
      }),
    )
    const options = { stepMs, ticks, discard }
    const { data, drawn, written } = await measurePage(browser, pageUrl, construct, options, remaining, defer)
    const { seqs, samples, notValid, lost } = frameSamples(data, discard, ticks, written.keys())
    const from = data.arrivals[discard].at
    const to = data.arrivals[discard + ticks - 1].at
    const moved = new Set(seqs.flatMap((seq) => written.get(seq) ?? []))
    return {
      result: {
        kind: 'frame',
        mode,
        stepMs,
        counts: countsOf(construct.hub.read().store as Model, moved.size),
        samples: { main: samples, second: frameCommitSamples(data, from, to) },
        motion: motionSamples(data, from, to),
        notValid,
        environment: { ...environment(), browser: `Chromium ${browser.version()}` },
        loadAverage,
        ...runStamp(),
      },
      drawn,
      dev: data.dev,
      lost,
      drawnBeforeProbe: data.drawnBeforeProbe,
      drawnX: drawnXCount(data, from, to),
    }
  })
