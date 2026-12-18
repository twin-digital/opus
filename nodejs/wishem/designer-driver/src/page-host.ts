import { spawn, type ChildProcess } from 'node:child_process'
import { rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, type Browser, type Page } from '@playwright/test'
import type { CallResult, Command, SessionFile } from './index.js'
import { createActions } from './page-actions.js'
import { freePort } from './ports.js'
import { readSession, sessionFolder, writeSession } from './session-file.js'

type ActionCommand = Exclude<Command, 'open' | 'close'>

/**
 * The action of each command that runs on the page. Each action gets the one page of the session and the body of
 * the call.
 */
export type PageActions = Partial<Record<ActionCommand, (page: Page, body: object) => Promise<CallResult>>>

const ACTION_COMMANDS: readonly string[] = ['wish', 'wait-reply', 'click', 'fill', 'controls', 'key', 'shot', 'state']

export interface EndpointOptions {
  token: string
  page: Page
  actions: PageActions
  /**
   * The reason of the failure of the session, or `undefined` while the session works.
   */
  failure: () => string | undefined
  /**
   * Stops the session. Runs for a call of `close`.
   */
  close: () => Promise<void>
  /**
   * Runs after the answer to `close` is sent.
   */
  closed?: () => void
}

export interface Endpoint {
  /**
   * `http://127.0.0.1:<port>`
   */
  url: string
  /**
   * The number of calls with the right token that the endpoint has got.
   */
  calls: () => number
  stop: () => Promise<void>
}

const send = (response: import('node:http').ServerResponse, status: number, body: object) => {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

const readBody = (request: import('node:http').IncomingMessage): Promise<object> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('error', reject)
    request.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text === '' ? {} : (JSON.parse(text) as object))
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  })

/**
 * Starts the control endpoint on 127.0.0.1. Each call is `POST /<command>` with the bearer token.
 * A call that comes while an action runs waits for it. `close` runs at once.
 */
export const createEndpoint = async ({
  token,
  page,
  actions,
  failure,
  close,
  closed,
}: EndpointOptions): Promise<Endpoint> => {
  let queue: Promise<unknown> = Promise.resolve()
  let calls = 0

  const runAction = async (command: ActionCommand, body: object): Promise<CallResult> => {
    const reason = failure()
    if (reason !== undefined) {
      return { exitCode: 1, out: '', err: `${command}: the session failed: ${reason}` }
    }
    const action = actions[command]
    if (action === undefined) {
      return { exitCode: 1, out: '', err: `${command}: not implemented` }
    }
    try {
      return await action(page, body)
    } catch (error) {
      return { exitCode: 1, out: '', err: `${command}: ${error instanceof Error ? error.message : String(error)}` }
    }
  }

  const server: Server = createServer((request, response) => {
    void (async () => {
      if (request.headers.authorization !== `Bearer ${token}`) {
        request.resume()
        send(response, 403, { error: 'wrong token' })
        return
      }
      calls++
      const command = (request.url ?? '').replace(/^\//, '')
      if (request.method !== 'POST' || (command !== 'close' && !ACTION_COMMANDS.includes(command))) {
        request.resume()
        send(response, 404, { error: 'unknown call' })
        return
      }
      let body: object
      try {
        body = await readBody(request)
      } catch {
        send(response, 400, { error: 'the body is not JSON' })
        return
      }
      if (command === 'close') {
        await close()
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ exitCode: 0, out: '' } satisfies CallResult), () => {
          closed?.()
        })
        return
      }
      const result = queue.then(() => runAction(command as ActionCommand, body))
      queue = result.catch(() => undefined)
      send(response, 200, await result)
    })()
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${String(port)}`,
    calls: () => calls,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => {
          resolve()
        })
      }),
  }
}

/**
 * The launcher file of the checkout that holds the driver: `bin/wishem.js` of `@thrashplay/wishem`.
 */
export const defaultLauncher = (): string =>
  join(dirname(fileURLToPath(import.meta.resolve('@thrashplay/wishem'))), '..', 'bin', 'wishem.js')

export interface PageHostOptions {
  token: string
  container: string
  wishem?: string
  port?: number
  hubPort?: number
  /**
   * The absolute path of the work folder.
   */
  work?: string
  width: number
  /**
   * Seconds that the page can take to show the dock.
   */
  startLimit: number
}

const VIEWPORT_HEIGHT = 950
const WORKBENCH_GRACE_MS = 15_000
const URL_LINE = /^wishem: workbench at (\S+)/

const signalGroup = (pid: number | undefined, signal: NodeJS.Signals) => {
  if (pid === undefined) {
    return
  }
  try {
    process.kill(-pid, signal)
  } catch {
    // The group has ended.
  }
}

const say = (message: string) => {
  process.stdout.write(`driver: ${message}\n`)
}

/**
 * Runs the page host: starts the workbench, opens the page, serves the control endpoint, and stops all of it on
 * `close`, SIGTERM, or SIGINT. Ends with exit code 0 after a stop, and with exit code 1 when the start fails.
 */
export const runPageHost = async (project: string, options: PageHostOptions): Promise<void> => {
  const session: SessionFile = {
    version: 1,
    state: 'starting',
    project,
    token: options.token,
    sessionPid: process.ppid,
    pageHostPid: process.pid,
    container: options.container,
    ...(options.work === undefined ? {} : { work: options.work }),
    startedAt: readSession(project)?.startedAt ?? new Date().toISOString(),
  }
  const save = (change: Partial<SessionFile>) => {
    Object.assign(session, change)
    writeSession(session)
  }
  save({})

  let workbench: ChildProcess | undefined
  let workbenchEnded: Promise<void> = Promise.resolve()
  let browser: Browser | undefined
  let endpoint: Endpoint | undefined
  let failure: string | undefined
  let stopping: Promise<void> | undefined

  const fail = (reason: string) => {
    if (failure !== undefined || stopping !== undefined) {
      return
    }
    failure = reason
    say(`failed: ${reason}`)
    save({ state: 'failed', reason })
  }

  /**
   * Ends the workbench group and the browser. Removes the session file unless `keepFile` is set.
   */
  const stop = (keepFile = false): Promise<void> => {
    stopping ??= (async () => {
      signalGroup(workbench?.pid, 'SIGTERM')
      const timer = setTimeout(() => {
        signalGroup(workbench?.pid, 'SIGKILL')
      }, WORKBENCH_GRACE_MS)
      await workbenchEnded
      clearTimeout(timer)
      signalGroup(workbench?.pid, 'SIGKILL')
      await browser?.close().catch(() => undefined)
      if (!keepFile) {
        rmSync(join(sessionFolder(project), 'session.json'), { force: true })
      }
    })()
    return stopping
  }

  const exit = (code: number) => {
    void (endpoint?.stop() ?? Promise.resolve()).then(() => process.exit(code))
  }
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      void stop().then(() => {
        exit(0)
      })
    })
  }

  // The session file stays with the reason: `open` reads it and does the cleanup.
  const endStart = async (reason: string): Promise<void> => {
    fail(reason)
    await stop(true)
    exit(1)
  }

  try {
    const port = options.port ?? (await freePort())
    const hubPort = options.hubPort ?? (await freePort())
    const [command = '', ...launcherArgs] =
      options.wishem === undefined ? [process.execPath, defaultLauncher()] : [options.wishem]
    let started = false
    const url = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        command,
        [...launcherArgs, 'workbench', project, '--port', String(port), '--hub-port', String(hubPort)],
        {
          detached: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      )
      workbench = child
      workbenchEnded = new Promise<void>((resolveEnded) => {
        child.once('exit', () => {
          resolveEnded()
        })
      })
      save({ workbenchPid: child.pid })
      let pending = ''
      const onData = (chunk: Buffer) => {
        process.stdout.write(chunk)
        pending += chunk.toString('utf8')
        const lines = pending.split('\n')
        pending = lines.pop() ?? ''
        for (const line of lines) {
          const match = URL_LINE.exec(line)
          if (match?.[1] !== undefined) {
            started = true
            resolve(match[1])
          }
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('error', reject)
      child.once('exit', (code, signal) => {
        const reason = `the workbench ended with ${signal === null ? `exit code ${String(code)}` : `signal ${signal}`}`
        if (!started) {
          reject(new Error(reason))
        }
        fail(reason)
      })
    })
    const wsEndpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
    if (wsEndpoint === undefined) {
      throw new Error('WISHEM_BROWSER_WS_ENDPOINT is not set')
    }
    browser = await chromium.connect(wsEndpoint, { exposeNetwork: '<loopback>' })
    browser.on('disconnected', () => {
      fail('the browser disconnected')
    })
    const context = await browser.newContext({ viewport: { width: options.width, height: VIEWPORT_HEIGHT } })
    const page = await context.newPage()
    await page.goto(url)
    await page.locator('aside[aria-label="Wishes"]').waitFor({ state: 'visible', timeout: options.startLimit * 1000 })
    endpoint = await createEndpoint({
      token: options.token,
      page,
      actions: createActions(project),
      failure: () => failure,
      close: () => stop(),
      closed: () => {
        exit(0)
      },
    })
    save({ state: 'open', url, endpoint: endpoint.url })
    say(`open: ${url}`)
  } catch (error) {
    await endStart(error instanceof Error ? error.message : String(error))
  }
}

const entry = process.argv.at(1)
const project = process.argv.at(2)
const optionsJson = process.argv.at(3)

if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  if (project === undefined || optionsJson === undefined) {
    process.stderr.write('usage: page-host.js <project> <options JSON>\n')
    process.exit(1)
  }
  await runPageHost(project, JSON.parse(optionsJson) as PageHostOptions)
}
