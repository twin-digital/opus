// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { connect, createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { startWorkbench, StartError } from '../scripts/start.js'

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
const TOOL_LINE = /^wishem: tool server at (http:\/\/127\.0\.0\.1:(\d+)\/mcp)$/m
const LINE_LIMIT_MS = 15000
const EXIT_LIMIT_MS = 15000

const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const refuses = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      resolve(true)
    })
  })

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === 'object') {
          resolve(address.port)
        } else {
          reject(new Error('no port'))
        }
      })
    })
  })

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
  /** Resolves when the output has the text. */
  line: (text: string | RegExp) => Promise<void>
}

describe('the tool server of the start script', () => {
  let folder = ''
  let model = ''
  let views = ''
  let product = ''
  let productViews = ''
  let productScripts = ''
  const children: ChildProcess[] = []
  const blockers: Server[] = []
  const closers: (() => Promise<void> | void)[] = []

  const run = (command: string[]): Run => {
    const child = spawn('node', command, { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    children.push(child)
    let text = ''
    const waiters: { test: string | RegExp; resolve: () => void }[] = []
    const matches = (test: string | RegExp) => (typeof test === 'string' ? text.includes(test) : test.test(text))
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
      for (const waiter of waiters.splice(0)) {
        if (matches(waiter.test)) {
          waiter.resolve()
        } else {
          waiters.push(waiter)
        }
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    const line = (test: string | RegExp) =>
      within(
        new Promise<void>((resolve, reject) => {
          if (matches(test)) {
            resolve()
            return
          }
          waiters.push({ test, resolve })
          void exit.then(() => {
            reject(new Error(`the process ended before the line:\n${text}`))
          })
        }),
        LINE_LIMIT_MS,
        () => `the line ${String(test)}:\n${text}`,
      )
    return { child, output: () => text, exit, line }
  }

  const start = (args: string[]) =>
    run([script, '--model', model, '--views', views, '--port', '0', '--hub-port', '0', '--no-view-types', ...args])

  const startFromCode = (toolPort: number) =>
    run([
      '--input-type=module',
      '-e',
      `const { runWorkbench } = await import(${JSON.stringify(script)}); await runWorkbench({ model: ${JSON.stringify(model)}, views: ${JSON.stringify(views)}, port: 0, hubPort: 0, viewTypes: false, toolPort: ${String(toolPort)} })`,
    ])

  const blockedPort = async () => {
    const blocker = createServer()
    blockers.push(blocker)
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    return (blocker.address() as { port: number }).port
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-tools-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    views = join(folder, 'views')
    mkdirSync(views)
    cpSync(appBarSidecar, join(views, 'AppBar.view.json'))
    product = join(folder, 'product')
    cpSync(join(sample, 'model'), product, { recursive: true })
    productViews = join(folder, 'product-views')
    cpSync(join(sample, 'views', 'react'), productViews, { recursive: true })
    productScripts = join(folder, 'product-scripts')
    cpSync(join(sample, 'scripts'), productScripts, { recursive: true })
  })

  afterEach(async () => {
    for (const child of children.splice(0)) {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, 'SIGKILL')
        }
      } catch {
        // The group is already gone.
      }
    }
    for (const close of closers.splice(0)) {
      await close()
    }
    await Promise.all(blockers.splice(0).map((blocker) => new Promise((resolve) => blocker.close(resolve))))
    rmSync(folder, { recursive: true, force: true })
  })

  it('prints the address of the tool server before the address of the page', { timeout: 20000 }, async () => {
    const started = start([])
    await started.line('wishem: workbench at')

    const text = started.output()
    expect(TOOL_LINE.exec(text)).not.toBeNull()
    expect(text.indexOf('wishem: tool server at')).toBeLessThan(text.indexOf('wishem: workbench at'))
  })

  it('gives the tool server the folders of the workbench and of the product', { timeout: 20000 }, async () => {
    const workbench = await startWorkbench({
      model,
      views,
      product,
      productViews,
      productScripts,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: () => undefined,
    })
    closers.push(() => workbench.close())
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'test', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(session.url), {
        requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
      }),
    )
    closers.push(() => client.close())

    const result = await client.callTool({ name: 'query', arguments: { target: 'product' } })
    const types = (
      result.structuredContent as {
        componentTypes: { label: string; scripts: { name: string }[]; views: { name: string }[] }[]
      }
    ).componentTypes
    const color = types.find((type) => type.label === 'Color')
    expect(color?.scripts.map((entry) => entry.name)).toEqual(['Color'])
    expect(color?.views.map((entry) => entry.name)).toEqual(['ClearColor'])

    const base = await client.callTool({ name: 'query', arguments: { target: 'workbench' } })
    const appBar = (base.structuredContent as { componentTypes: { label: string; views: unknown[] }[] }).componentTypes
    expect(appBar.find((type) => type.label === 'AppBar')?.views).toHaveLength(1)
  })

  it('stops the tool server with the workbench', { timeout: 20000 }, async () => {
    const lines: string[] = []
    const workbench = await startWorkbench({
      model,
      views,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: (line) => lines.push(line),
    })
    const port = Number(new URL(workbench.tools.url).port)
    expect(lines).toContain(`wishem: tool server at ${workbench.tools.url}`)
    expect(await refuses(port)).toBe(false)

    await workbench.close()

    expect(await refuses(port)).toBe(true)
  })

  it('stops each part and fails when the tool server cannot listen', { timeout: 20000 }, async () => {
    const lines: string[] = []
    const toolPort = await blockedPort()
    const hubPort = await freePort()
    const pagePort = await freePort()

    await expect(
      startWorkbench({
        model,
        views,
        viewTypes: false,
        port: pagePort,
        hubPort,
        toolPort,
        log: (line) => lines.push(line),
      }),
    ).rejects.toBeInstanceOf(StartError)

    expect(lines.some((line) => line.startsWith('wishem: the tool server') && line.includes(String(toolPort)))).toBe(
      true,
    )
    expect(lines.some((line) => line.startsWith('wishem: workbench at'))).toBe(false)
    expect(await refuses(hubPort)).toBe(true)
    expect(await refuses(pagePort)).toBe(true)
  })

  it(
    'ends with exit code 0 after an interrupt and refuses the port of the tool server',
    { timeout: 20000 },
    async () => {
      const started = start([])
      await started.line('wishem: workbench at')
      const port = Number(TOOL_LINE.exec(started.output())?.[2])
      expect(await refuses(port)).toBe(false)

      started.child.kill('SIGINT')

      expect(await within(started.exit, EXIT_LIMIT_MS, () => started.output())).toBe(0)
      expect(await refuses(port)).toBe(true)
    },
  )

  it('ends with a non-zero exit code when the tool server cannot listen', { timeout: 20000 }, async () => {
    const started = startFromCode(await blockedPort())

    expect(await within(started.exit, EXIT_LIMIT_MS, () => started.output())).toBe(1)
    expect(started.output()).toMatch(/wishem: the tool server/)
    expect(started.output()).not.toContain('wishem: workbench at')
  })
})
