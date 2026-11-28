// Serves the PixiJS page and passes its link to the sample construct.
// Usage: node start.ts [--port <number>] [--hub-port <number>]
import type { AddressInfo } from 'node:net'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'
import { quietLinkErrors } from './proxy-errors.ts'

export interface PixiStartOptions {
  /** The port of the page. Default 5174. Use 0 to let the system select a port. */
  port?: number
  /** The port of the sample construct. Default 4750. */
  hubPort?: number
  /** Default: write to the terminal. */
  log?: (line: string) => void
}

export interface PixiStart {
  /** For example `http://127.0.0.1:5174/`. */
  pageUrl: string
  /** The link of the sample construct, for example `ws://127.0.0.1:4750/link`. */
  linkUrl: string
  /** Stops the page server. Gives the same promise on each call. */
  close(): Promise<void>
}

/** The start failed and the script already wrote the reason. */
export class StartError extends Error {}

const DEFAULT_PAGE_PORT = 5174
const DEFAULT_HUB_PORT = 4750
const HUB_ADDRESS = '127.0.0.1'
const PAGE_ADDRESS = '127.0.0.1'
const packageRoot = resolve(import.meta.dirname, '..')

const isPortInUse = (error: unknown) =>
  error instanceof Error &&
  ((error as { code?: string }).code === 'EADDRINUSE' || error.message.includes('already in use'))

const HELD_LINE = 'wishem: the start is held'

/** With `WISHEM_TEST_HOLD_START=1`, holds the start until SIGINT or SIGTERM arrives. Only the tests set it. */
const holdForTest = async (log: (line: string) => void) => {
  if (process.env.WISHEM_TEST_HOLD_START !== '1') {
    return
  }
  const arrived = new Promise<void>((resolve) => {
    const release = () => {
      resolve()
    }
    process.once('SIGTERM', release)
    process.once('SIGINT', release)
  })
  log(HELD_LINE)
  await arrived
}

/** Runs the callback and removes the SIGTERM listeners that it adds, so that a signal does not end the process at once. */
const withoutAddedExitHandlers = async <T>(create: () => Promise<T>): Promise<T> => {
  const before = new Set(process.listeners('SIGTERM'))
  const result = await create()
  for (const added of process.listeners('SIGTERM')) {
    if (!before.has(added)) {
      process.removeListener('SIGTERM', added)
    }
  }
  return result
}

export const startPixi = async (options: PixiStartOptions = {}): Promise<PixiStart> => {
  const { port = DEFAULT_PAGE_PORT, hubPort = DEFAULT_HUB_PORT } = options
  const log =
    options.log ??
    ((line: string) => {
      console.log(line)
    })
  const linkUrl = `ws://${HUB_ADDRESS}:${String(hubPort)}/link`

  let server: Awaited<ReturnType<typeof createServer>> | undefined
  try {
    server = await withoutAddedExitHandlers(() =>
      createServer({
        root: packageRoot,
        logLevel: 'warn',
        server: {
          host: PAGE_ADDRESS,
          port,
          strictPort: true,
          ws: false,
          proxy: {
            '^/link$': {
              target: `http://${HUB_ADDRESS}:${String(hubPort)}`,
              ws: true,
              changeOrigin: false,
              configure: quietLinkErrors(linkUrl, log),
            },
          },
        },
      }),
    )
    await holdForTest(log)
    await server.listen()
  } catch (error) {
    try {
      await server?.close()
    } catch {
      // The start error below is the one to report.
    }
    if (isPortInUse(error)) {
      log(`wishem: port ${String(port)} is in use`)
      throw new StartError('the port of the page is in use')
    }
    throw error
  }

  const running = server
  const pageUrl = `http://${PAGE_ADDRESS}:${String((running.httpServer?.address() as AddressInfo).port)}/`
  log(`wishem: PixiJS page at ${pageUrl}`)
  log(`wishem: the page connects to ${linkUrl}`)

  let closing: Promise<void> | undefined
  return {
    pageUrl,
    linkUrl,
    close: () => {
      closing ??= running.close()
      return closing
    },
  }
}

const parsePort = (name: string, value: string | undefined, fallback: number) => {
  if (value === undefined) {
    return fallback
  }
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0 || number > 65535) {
    throw new Error(`${name} must be a number from 0 to 65535`)
  }
  return number
}

const main = async () => {
  try {
    const { values } = parseArgs({
      options: {
        port: { type: 'string' },
        'hub-port': { type: 'string' },
      },
    })
    // The handlers are in place before the start. A signal during the start stops the server when the start ends.
    const state: { requested: boolean; run?: () => void } = { requested: false }
    const stop = () => {
      if (state.requested) {
        return
      }
      process.exitCode = 0 // Vite keeps an exit code that is set
      state.requested = true
      state.run?.()
    }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
    const start = await startPixi({
      port: parsePort('--port', values.port, DEFAULT_PAGE_PORT),
      hubPort: parsePort('--hub-port', values['hub-port'], DEFAULT_HUB_PORT),
    })
    const stopServer = () => {
      start.close().then(
        () => process.exit(0),
        (error: unknown) => {
          console.error(`wishem: cannot stop: ${String(error)}`)
          process.exit(1)
        },
      )
    }
    state.run = stopServer
    if (state.requested) {
      stopServer()
    }
  } catch (error) {
    if (!(error instanceof StartError)) {
      console.error(error instanceof Error ? `wishem: ${error.message}` : error)
    }
    process.exit(1)
  }
}

if (import.meta.filename === process.argv[1]) {
  void main()
}
