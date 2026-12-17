// @vitest-environment node
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { request as httpRequest } from 'node:http'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer, connect, type Server } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { storeInputs } from '@thrashplay/wishem-core'
import type { startConstruct } from '@thrashplay/wishem-host-nodejs'
import { createWishList } from '@thrashplay/wishem-agent'
import { createHub, hubInputs, openLink, webSocketChannel, type Hub, type HubEvent } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { OPTION_SPEC, optionsFromValues, runWorkbench, startWorkbench, StartError } from '../scripts/start.js'
import { importHeaders, pngHeader } from './test/import-http.js'
import { watchServers } from './test/watch-servers.js'

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))

const fsModule = vi.hoisted(() => ({ watch: vi.fn() }))

vi.mock('node:fs', async (importActual) => {
  const actual = await importActual<typeof import('node:fs')>()
  fsModule.watch.mockImplementation(actual.watch)
  return { ...actual, watch: fsModule.watch }
})

const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

const managerModule = vi.hoisted(() => ({ attachConstructManager: vi.fn() }))

vi.mock('@thrashplay/wishem-construct-manager/node', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-construct-manager/node')>()
  managerModule.attachConstructManager.mockImplementation(actual.attachConstructManager)
  return { ...actual, attachConstructManager: managerModule.attachConstructManager }
})

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})
vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sampleProduct = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const sampleViews = join(import.meta.dirname, '..', '..', 'sample-product', 'views', 'react')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const ENTITY = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'

/**
 * Opens a link at the address with one input subsystem and one output subsystem.
 */
const openTestLink = async (address: string) => {
  const socket = new WebSocket(address)
  const channel = await webSocketChannel(socket)
  const link = await openLink(channel, [
    { id: 'tester', kind: 'input' },
    { id: 'reader', kind: 'output' },
  ])
  return { link, socket, tester: link.ports.tester, reader: link.ports.reader }
}

/**
 * The JSON text of the part `store` that the hub gives at the address.
 */
const readStore = async (address: string) => {
  const { link, reader } = await openTestLink(address)
  const text = JSON.stringify(reader.read().store)
  link.close()
  return text
}

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

const until = async (check: () => boolean, describeState: () => string, ms = 20000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

const refuses = (host: string, port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, host)
    socket.once('connect', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      resolve(true)
    })
  })

describe('the start script of the workbench', () => {
  let folder = ''
  let model = ''
  let views = ''
  const children: ChildProcess[] = []
  const blockers: Server[] = []

  const start = (args: string[]): Run => {
    const child = spawn('node', [script, '--model', model, '--views', views, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    children.push(child)
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    return { child, output: () => text, exit }
  }

  /**
   * Starts with system-selected ports. Resolves with the two addresses.
   */
  const startReady = async () => {
    const run = start(['--port', '0', '--hub-port', '0'])
    const found = () => /wishem: workbench at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(run.output())
    await until(
      () => found() !== null || run.child.exitCode !== null,
      () => run.output(),
    )
    const page = found()?.[1]
    const link = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1]
    if (page === undefined || link === undefined) {
      expect.fail(`the script stopped with no address:\n${run.output()}`)
    }
    return { run, page, link }
  }

  beforeEach(() => {
    vite.createServer.mockReset()
    vite.createServer.mockRejectedValue(new Error('plugin failed'))
    hostModule.startConstruct.mockClear()
    managerModule.attachConstructManager.mockClear()
    folder = mkdtempSync(join(tmpdir(), 'workbench-start-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    views = join(folder, 'views')
    mkdirSync(views)
    cpSync(appBarSidecar, join(views, 'AppBar.view.json'))
  })

  afterEach(async () => {
    for (const child of children.splice(0)) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = new Promise((resolve) => child.once('close', resolve))
        child.kill('SIGKILL')
        await closed
      }
    }
    await Promise.all(blockers.splice(0).map((blocker) => new Promise((resolve) => blocker.close(resolve))))
    rmSync(folder, { recursive: true, force: true })
  })

  it('prints the model folder, the address of the link, and the address of the page', { timeout: 30000 }, async () => {
    const { run } = await startReady()

    expect(run.output()).toMatch(
      new RegExp(
        `^wishem: model ${model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\nwishem: workbench views \\S+\\nwishem: link at ws://127\\.0\\.0\\.1:\\d+/link\\nwishem: tool server at http://127\\.0\\.0\\.1:\\d+/mcp\\nwishem: secret store at \\S+\\nwishem: workbench at http://127\\.0\\.0\\.1:\\d+/\\n`,
      ),
    )
  })

  it('resolves a relative --model against INIT_CWD', { timeout: 30000 }, async () => {
    const child = spawn('node', [script, '--model', './model', '--views', views, '--port', '0', '--hub-port', '0'], {
      env: { ...process.env, INIT_CWD: folder },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    children.push(child)
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))

    await until(
      () => text.includes('wishem: workbench at') || child.exitCode !== null,
      () => text,
    )

    expect(text).toContain(`wishem: model ${model}\n`)
    expect(text).toContain('wishem: workbench at')
  })

  it('serves the HTML page', { timeout: 30000 }, async () => {
    const { page } = await startReady()

    const response = await fetch(page)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/html')
    expect(await response.text()).toContain('<div id="root">')
  })

  it('serves a link through the address of the page, and an input changes state.json', { timeout: 30000 }, async () => {
    const { page } = await startReady()
    const { link, tester, reader } = await openTestLink(new URL('link', page.replace('http:', 'ws:')).href)

    try {
      expect(JSON.stringify(reader.read().store)).toContain('"Wishem"')
      const result = await tester.submit(
        storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'Through the page' }),
      )

      expect(result.ok).toBe(true)
      await vi.waitFor(() => {
        expect(readFileSync(join(model, 'state.json'), 'utf8')).toContain('Through the page')
      })
    } finally {
      link.close()
    }
  })

  it('sends an applied event after a change to state.json', { timeout: 30000 }, async () => {
    const { link: address } = await startReady()
    const { link, reader } = await openTestLink(address)

    try {
      const first = reader.read().store
      const file = join(model, 'state.json')
      writeFileSync(file, readFileSync(file, 'utf8').replace('"Wishem"', '"Changed"'))
      await vi.waitFor(
        () => {
          expect(JSON.stringify(reader.read().store)).toContain('"Changed"')
        },
        { timeout: 20000 },
      )

      expect(reader.read().store).not.toBe(first)
    } finally {
      link.close()
    }
  })

  it('stops with exit code 0 on an interrupt and closes both addresses', { timeout: 30000 }, async () => {
    const { run, page, link } = await startReady()

    run.child.kill('SIGINT')

    expect(await run.exit).toBe(0)
    expect(await refuses('127.0.0.1', Number(new URL(page).port))).toBe(true)
    expect(await refuses('127.0.0.1', Number(new URL(link).port))).toBe(true)
  })

  it('stops with exit code 0 when a second signal comes during the stop', { timeout: 30000 }, async () => {
    const { run } = await startReady()

    run.child.kill('SIGINT')
    run.child.kill('SIGINT')

    expect(await run.exit).toBe(0)
  })

  it('stops with exit code 0 on a terminate signal', { timeout: 30000 }, async () => {
    const { run } = await startReady()

    run.child.kill('SIGTERM')

    expect(await run.exit).toBe(0)
  })

  it(
    'stops with exit code 0 on a terminate signal that arrives with the page address',
    { timeout: 30000 },
    async () => {
      const run = start(['--port', '0', '--hub-port', '0'])
      let sent = false
      run.child.stdout?.on('data', () => {
        if (!sent && run.output().includes('wishem: workbench at')) {
          sent = true
          run.child.kill('SIGTERM')
        }
      })

      expect(await run.exit).toBe(0)
    },
  )

  it('names state.json and serves no page when the model is not valid JSON', { timeout: 30000 }, async () => {
    writeFileSync(join(model, 'state.json'), '{ not json')
    const run = start(['--port', '0', '--hub-port', '0'])

    expect(await run.exit).toBe(1)
    expect(run.output()).toContain('wishem: problem in state.json:1:3: the text is not valid JSON')
    expect(run.output()).toContain('wishem: the model is not correct, so the workbench did not start')
    expect(run.output()).not.toContain('workbench at')
  })

  it('names the port and fails when the page port is in use', { timeout: 30000 }, async () => {
    const blocker = createServer()
    blockers.push(blocker)
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const pagePort = (blocker.address() as { port: number }).port

    const run = start(['--port', String(pagePort), '--hub-port', '0'])

    expect(await run.exit).toBe(1)
    expect(run.output()).toContain(`wishem: port ${pagePort} is in use`)
  })

  it('closes the construct when the page server cannot be created', { timeout: 30000 }, async () => {
    const servers = watchServers()

    await expect(
      startWorkbench({ model, views, viewTypes: false, port: 0, hubPort: 0, log: () => undefined }),
    ).rejects.toThrow('plugin failed')

    expect(servers.listened()).toBeGreaterThan(0)
    expect(servers.open()).toEqual([])
  })

  describe('a failed start after the agent attached', () => {
    /**
     * Counts the closes of the port that the agent subsystem attached.
     */
    const countAgentCloses = () => {
      const startActual = hostModule.startConstruct.getMockImplementation()
      const counts = { runner: 0 }
      hostModule.startConstruct.mockImplementationOnce(async (options: unknown) => {
        const construct = (await startActual?.(options)) as Awaited<ReturnType<typeof startConstruct>>
        const attach = construct.hub.attach.bind(construct.hub)
        construct.hub.attach = (subsystem) => {
          const port = attach(subsystem)
          if (subsystem.id === 'agent-runner') {
            const close = port.close.bind(port)
            port.close = () => {
              counts.runner += 1
              close()
            }
          }
          return port
        }
        return construct
      })
      return counts
    }

    it('closes the agent when the page server cannot be created', { timeout: 30000 }, async () => {
      const counts = countAgentCloses()

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: 0, hubPort: 0, log: () => undefined }),
      ).rejects.toThrow('plugin failed')

      expect(counts.runner).toBe(1)
    })

    it('closes the agent when the page server cannot listen', { timeout: 30000 }, async () => {
      const counts = countAgentCloses()
      vite.createServer.mockResolvedValue({
        listen: () => Promise.reject(new Error('listen failed')),
        close: () => Promise.resolve(),
      })

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: 0, hubPort: 0, log: () => undefined }),
      ).rejects.toThrow('listen failed')

      expect(counts.runner).toBe(1)
    })

    it('closes each server when the page port is in use', { timeout: 30000 }, async () => {
      const actual = await vi.importActual<typeof import('vite')>('vite')
      vite.createServer.mockImplementation(actual.createServer)
      const counts = countAgentCloses()
      const blocker = createServer()
      blockers.push(blocker)
      await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
      const pagePort = (blocker.address() as { port: number }).port
      const servers = watchServers()

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: pagePort, hubPort: 0, log: () => undefined }),
      ).rejects.toThrow('the port of the page is in use')

      expect(counts.runner).toBe(1)
      expect(servers.listened()).toBeGreaterThan(0)
      expect(servers.open()).toEqual([])
    })
  })

  describe('a failed start with a session log', () => {
    const sessionFolder = () => join(mkdtempSync(join(tmpdir(), 'wishem-sessions-')), 'sessions')

    it('leaves no session file when the page port is in use', { timeout: 30000 }, async () => {
      const actual = await vi.importActual<typeof import('vite')>('vite')
      vite.createServer.mockImplementation(actual.createServer)
      const blocker = createServer()
      blockers.push(blocker)
      await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
      const pagePort = (blocker.address() as { port: number }).port
      const sessions = sessionFolder()

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: pagePort, hubPort: 0, sessions, log: () => undefined }),
      ).rejects.toThrow('the port of the page is in use')

      expect(readdirSync(sessions)).toEqual([])
      rmSync(resolve(sessions, '..'), { recursive: true, force: true })
    })

    it('leaves no session file when the page server cannot listen', { timeout: 30000 }, async () => {
      vite.createServer.mockResolvedValue({
        listen: () => Promise.reject(new Error('listen failed')),
        close: () => Promise.resolve(),
      })
      const sessions = sessionFolder()

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: 0, hubPort: 0, sessions, log: () => undefined }),
      ).rejects.toThrow('listen failed')

      expect(readdirSync(sessions)).toEqual([])
      rmSync(resolve(sessions, '..'), { recursive: true, force: true })
    })
  })

  it('does not pass a path that only starts with /link to the construct', { timeout: 30000 }, async () => {
    const { page } = await startReady()

    const response = await fetch(new URL('linkx', page))

    expect(response.headers.get('content-type') ?? '').not.toContain('json')
    expect(await response.text()).not.toContain('No such path')
  })

  it(
    'reports the failure of the page and closes the construct when the page server also cannot close',
    { timeout: 30000 },
    async () => {
      const servers = watchServers()
      vite.createServer.mockResolvedValue({
        listen: () => Promise.reject(new Error('listen failed')),
        close: () => Promise.reject(new Error('close failed')),
      })

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: 0, hubPort: 0, log: () => undefined }),
      ).rejects.toThrow('listen failed')

      expect(servers.listened()).toBeGreaterThan(0)
      expect(servers.open()).toEqual([])
    },
  )

  it('asks for port 5173 for the page and 4747 for the hub by default', { timeout: 30000 }, async () => {
    const constructClose = vi.fn(() => Promise.resolve())
    hostModule.startConstruct.mockResolvedValueOnce({
      url: 'http://127.0.0.1:4747',
      linkUrl: 'ws://127.0.0.1:4747/link',
      bytes: {},
      hub: createHub({ subsystems: [createWishList()] }),
      close: constructClose,
    })
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5173 }), on: () => undefined },
      close: () => Promise.resolve(),
    })

    const workbench = await startWorkbench({ model, views, viewTypes: false, log: () => undefined })

    expect(hostModule.startConstruct).toHaveBeenCalledWith(expect.objectContaining({ port: 4747 }))
    expect(vite.createServer).toHaveBeenCalledWith(
      expect.objectContaining({ server: expect.objectContaining({ port: 5173 }) }),
    )
    await workbench.close()
  })

  it('gives the page server the runner config loader and no fs list by default', { timeout: 30000 }, async () => {
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5173 }), on: () => undefined },
      close: () => Promise.resolve(),
    })

    const workbench = await startWorkbench({
      model,
      views: resolve(import.meta.dirname, 'views'),
      writeViews: false,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: () => undefined,
    })
    await workbench.close()

    const config = vite.createServer.mock.calls[0]?.[0] as {
      configLoader?: string
      server: { fs?: { allow?: string[] } }
    }
    expect(config.configLoader).toBe('runner')
    expect(config.server.fs?.allow?.length).toBeGreaterThan(0)
  })

  it('names the port and fails when the hub port is in use', { timeout: 30000 }, async () => {
    const blocker = createServer()
    blockers.push(blocker)
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const hubPort = (blocker.address() as { port: number }).port

    const run = start(['--port', '0', '--hub-port', String(hubPort)])

    expect(await run.exit).toBe(1)
    expect(run.output()).toContain(`wishem: port ${hubPort} is in use`)
    expect(run.output()).not.toContain('workbench at')
  })

  const external = Object.values(networkInterfaces())
    .flat()
    .find((address) => address?.family === 'IPv4' && !address.internal)

  it.skipIf(external === undefined)('listens on the loopback address only', { timeout: 30000 }, async () => {
    const { page } = await startReady()

    expect(await refuses(external?.address ?? '', Number(new URL(page).port))).toBe(true)
  })

  it(
    'closes the page server and the construct, and names the port, when the page cannot listen',
    { timeout: 30000 },
    async () => {
      const servers = watchServers()
      const close = vi.fn(() => Promise.resolve())
      vite.createServer.mockResolvedValue({
        listen: () => Promise.reject(Object.assign(new Error('listen failed'), { code: 'EADDRINUSE' })),
        close,
      })
      const lines: string[] = []

      await expect(
        startWorkbench({ model, views, viewTypes: false, port: 4321, hubPort: 0, log: (line) => lines.push(line) }),
      ).rejects.toBeInstanceOf(StartError)

      expect(lines).toContain('wishem: port 4321 is in use')
      expect(close).toHaveBeenCalledTimes(1)
      expect(servers.listened()).toBeGreaterThan(0)
      expect(servers.open()).toEqual([])
    },
  )

  describe('a manager that cannot close', () => {
    let product = ''

    /**
     * Makes the manager close with an error.
     */
    const breakManagerClose = () => {
      const actualAttach = managerModule.attachConstructManager.getMockImplementation()
      managerModule.attachConstructManager.mockImplementationOnce((options: never) => {
        const manager = (actualAttach as (options: never) => { close(): Promise<void> })(options)
        const close = manager.close.bind(manager)
        return {
          ...manager,
          close: async () => {
            await close()
            throw new Error('manager failed')
          },
        }
      })
    }

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
    })

    it('copies the bytes of the product into the workbench storage for the page', { timeout: 30000 }, async () => {
      const actual = await vi.importActual<typeof import('vite')>('vite')
      vite.createServer.mockImplementation(actual.createServer)
      const workbench = await startWorkbench({
        model,
        product,
        views,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      })
      try {
        const post = (path: string, headers: Record<string, string>, body?: Uint8Array<ArrayBuffer>) =>
          fetch(new URL(path, workbench.pageUrl), {
            method: 'POST',
            headers: { ...headers, Origin: new URL(workbench.pageUrl).origin },
            signal: AbortSignal.timeout(5000),
            ...(body === undefined ? {} : { body }),
          })
        const imported = await post('import?name=ring.png', importHeaders(), new Uint8Array(pngHeader(2, 2)))
        const { hash } = (await imported.json()) as { hash: string }
        const held = () => (workbench.hub.read().bytes as Record<string, unknown>)[hash]
        expect(held()).toBeUndefined()

        const copied = await post(`@wishem/pipeline-bytes?hash=${hash}`, {})

        expect([copied.status, await copied.json()]).toEqual([200, { hash }])
        expect(held()).toMatchObject({ mediaType: 'image/png' })
      } finally {
        await workbench.close()
      }
    })

    it('closes the page server and the construct on close', { timeout: 30000 }, async () => {
      const servers = watchServers()
      const close = vi.fn(() => Promise.resolve())
      vite.createServer.mockResolvedValue({
        listen: () => Promise.resolve(),
        httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
        close,
      })
      breakManagerClose()
      const workbench = await startWorkbench({
        model,
        product,
        views,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      })

      await expect(workbench.close()).rejects.toThrow('manager failed')

      expect(close).toHaveBeenCalledTimes(1)
      expect(servers.listened()).toBeGreaterThan(0)
      expect(servers.open()).toEqual([])
    })

    it(
      'closes the manager, the page server, and the construct when the keeper cannot stop',
      { timeout: 30000 },
      async () => {
        const servers = watchServers()
        const actual = await vi.importActual<typeof import('vite')>('vite')
        vite.createServer.mockImplementation(actual.createServer)
        const actualWatch = fsModule.watch.getMockImplementation() as typeof import('node:fs').watch
        fsModule.watch.mockImplementation((...args: Parameters<typeof actualWatch>) => {
          const watcher = actualWatch(...args)
          if (args[0] === views) {
            const close = watcher.close.bind(watcher)
            watcher.close = () => {
              close()
              throw new Error('keeper failed')
            }
          }
          return watcher
        })
        let managerClosed = false
        const actualAttach = managerModule.attachConstructManager.getMockImplementation()
        managerModule.attachConstructManager.mockImplementationOnce((options: never) => {
          const manager = (actualAttach as (options: never) => { close(): Promise<void> })(options)
          const close = manager.close.bind(manager)
          return {
            ...manager,
            close: async () => {
              managerClosed = true
              await close()
            },
          }
        })
        const workbench = await startWorkbench({ model, product, views, port: 0, hubPort: 0, log: () => undefined })

        await expect(workbench.close()).rejects.toThrow('keeper failed')
        fsModule.watch.mockImplementation(actualWatch)

        expect(managerClosed).toBe(true)
        expect(servers.listened()).toBeGreaterThan(0)
        expect(servers.open()).toEqual([])
      },
    )

    describe('runWorkbench with a manager that cannot close', () => {
      it(
        'sets exit code 0 at a signal, and reports a failed stop once with exit code 1',
        { timeout: 30000 },
        async () => {
          vite.createServer.mockResolvedValue({
            listen: () => Promise.resolve(),
            httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
            close: () => Promise.resolve(),
          })
          breakManagerClose()
          const handlers: Partial<Record<string, () => void>> = {}
          const exits: unknown[] = []
          const errors: string[] = []
          const logs: string[] = []
          const previousExitCode = process.exitCode
          vi.spyOn(process, 'on').mockImplementation(((event: string, listener: () => void) => {
            handlers[event] = listener
            return process
          }) as never)
          vi.spyOn(process, 'listeners').mockReturnValue([])
          vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
            exits.push(code)
          }) as never)
          vi.spyOn(console, 'error').mockImplementation((line: unknown) => {
            errors.push(String(line))
          })
          vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
            logs.push(String(line))
          })
          try {
            await runWorkbench({ model, product, views, viewTypes: false, port: 0, hubPort: 0 })
            process.exitCode = 5

            handlers.SIGTERM?.()
            handlers.SIGTERM?.()
            await until(
              () => exits.length > 0,
              () => 'no exit',
            )
            // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
            await new Promise((resolve) => setTimeout(resolve, 300))

            expect(Object.keys(handlers).sort()).toEqual(['SIGINT', 'SIGTERM'])
            expect(process.exitCode).toBe(0)
            expect(exits).toEqual([1])
            expect(errors).toEqual(['wishem: cannot stop: Error: manager failed'])
            expect(logs.some((line) => line.includes('cannot stop'))).toBe(false)
          } finally {
            vi.restoreAllMocks()
            process.exitCode = previousExitCode
          }
        },
      )
    })

    it(
      'closes the construct and reports the start error when the page server cannot start',
      { timeout: 30000 },
      async () => {
        const servers = watchServers()
        breakManagerClose()

        await expect(
          startWorkbench({ model, product, views, viewTypes: false, port: 0, hubPort: 0, log: () => undefined }),
        ).rejects.toThrow('plugin failed')

        expect(servers.listened()).toBeGreaterThan(0)
        expect(servers.open()).toEqual([])
      },
    )
  })

  it('sends each line to the log option, and stops both parts on close', { timeout: 30000 }, async () => {
    const servers = watchServers()
    const close = vi.fn(() => Promise.resolve())
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close,
    })
    const lines: string[] = []

    const workbench = await startWorkbench({
      model,
      views,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: (line) => lines.push(line),
    })

    expect(workbench.pageUrl).toBe('http://127.0.0.1:5555/')
    expect(workbench.linkUrl).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    expect(lines.slice(0, 6)).toEqual([
      `wishem: model ${model}`,
      `wishem: workbench views ${views}`,
      `wishem: link at ${workbench.linkUrl}`,
      `wishem: tool server at ${workbench.tools.url}`,
      `wishem: secret store at ${process.env.WISHEM_SECRETS_FILE ?? ''}`,
      `wishem: workbench at ${workbench.pageUrl}`,
    ])

    writeFileSync(join(model, 'state.json'), '{ not json')
    await vi.waitFor(() => {
      expect(lines).toContain('wishem: the last correct model stays')
    })

    await workbench.close()

    expect(close).toHaveBeenCalledTimes(1)
    expect(servers.listened()).toBeGreaterThan(0)
    expect(servers.open()).toEqual([])
  })

  it('gives the problem list of the construct, and a set shows in the part problems', { timeout: 30000 }, async () => {
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
    })
    const workbench = await startWorkbench({
      model,
      views,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: () => undefined,
    })
    try {
      expect(workbench.problems).toBeDefined()
      const row = { severity: 'error' as const, message: 'A fault.', source: 'run' as const, file: 'Count.ts', line: 3 }

      await workbench.problems?.set('fixture', [row])

      expect((workbench.hub.read().problems as Record<string, unknown[]>).fixture).toEqual([row])
      await workbench.problems?.set('fixture', [])
      expect((workbench.hub.read().problems as Record<string, unknown[]>).fixture).toBeUndefined()
    } finally {
      await workbench.close()
    }
  })

  it.each([
    ['--port', ['--port', '65536']],
    ['--port', ['--port', '1.5']],
    ['--port', ['--port=-1']],
    ['--port', ['--port', 'abc']],
    ['--hub-port', ['--hub-port', '65536']],
  ])('prints that %s must be a port number and stops with exit code 1', { timeout: 30000 }, async (name, args) => {
    const run = start(args)

    expect(await run.exit).toBe(1)
    expect(run.output()).toBe(`wishem: ${name} must be a number from 0 to 65535\n`)
  })

  it('prints that --product must be a folder and stops with exit code 1 for an empty value', async () => {
    const run = start(['--product', '', '--port', '0', '--hub-port', '0'])

    expect(await run.exit).toBe(1)
    expect(run.output()).toBe('wishem: --product must be a folder\n')
  }, 30000)

  it('prints the reason only one time when the model is not correct', { timeout: 30000 }, async () => {
    writeFileSync(join(model, 'state.json'), '{ not json')
    const run = start(['--port', '0', '--hub-port', '0'])

    await run.exit

    expect(run.output().match(/wishem: the model is not correct/g)).toHaveLength(1)
  })

  describe('a mounted product', () => {
    let product = ''
    const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
    })

    it(
      'prints the product folder after the model folder and gives the link the parts store, product, and constructs',
      { timeout: 30000 },
      async () => {
        const run = start(['--port', '0', '--hub-port', '0', '--product', product])
        await until(
          () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
          () => run.output(),
        )
        const page = /wishem: workbench at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(run.output())?.[1] ?? ''
        const { link, reader } = await openTestLink(new URL('link', page.replace('http:', 'ws:')).href)

        try {
          expect(run.output()).toMatch(
            new RegExp(
              `^wishem: model ${escaped(model)}\\nwishem: workbench views \\S+\\nwishem: product ${escaped(product)}\\n`,
            ),
          )
          expect(Object.keys(reader.read()).sort()).toEqual([
            'agent',
            'asset-files',
            'bytes',
            'changes',
            'code',
            'constructs',
            'problems',
            'product',
            'product-asset-files',
            'product-bytes',
            'product-load',
            'store',
          ])
          expect(JSON.stringify(reader.read().product)).toContain('#1d4ed8')
        } finally {
          link.close()
        }
      },
    )

    it('gives the link no part product when no product is mounted', { timeout: 30000 }, async () => {
      const { page, run } = await startReady()
      const { link, reader } = await openTestLink(new URL('link', page.replace('http:', 'ws:')).href)

      try {
        expect('product' in reader.read()).toBe(false)
        expect(run.output()).not.toContain('wishem: product')
      } finally {
        link.close()
      }
    })

    it(
      'names the absolute path and serves the page when the product is not valid JSON',
      { timeout: 30000 },
      async () => {
        writeFileSync(join(product, 'state.json'), '{ not json')
        const run = start(['--port', '0', '--hub-port', '0', '--product', product])
        await until(
          () => run.output().includes('workbench at') || run.child.exitCode !== null,
          () => run.output(),
        )

        expect(run.output()).toContain(
          `wishem: problem in ${join(product, 'state.json')}:1:3: the text is not valid JSON`,
        )
        expect(run.output()).toContain(
          'wishem: product: the model is not correct, so the product is empty until its files are correct',
        )
        expect(run.output()).toContain('workbench at')
        expect(run.output()).not.toContain('did not start')
      },
    )

    it('holds the product and starts no construct when the product is not valid JSON', { timeout: 30000 }, async () => {
      writeFileSync(join(product, 'state.json'), '{ not json')
      vite.createServer.mockResolvedValue({
        listen: () => Promise.resolve(),
        httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
        close: () => Promise.resolve(),
      })
      const workbench = await startWorkbench({
        model,
        product,
        views,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      })
      try {
        expect(hostModule.startConstruct).toHaveBeenCalledTimes(1)
        expect(workbench.hub.read()['product-load']).toEqual({ loaded: false })
        const result = await workbench.hub
          .attach({ id: 'held-check', kind: 'input' })
          .submit(constructInputs.start('play'))
        expect(result.ok).toBe(false)
      } finally {
        await workbench.close()
      }
    })

    it('starts the sample product alone with 4 component types and 1 entity', async () => {
      const actual = await vi.importActual<typeof import('@thrashplay/wishem-host-nodejs')>(
        '@thrashplay/wishem-host-nodejs',
      )
      const construct = await actual.startConstruct({ folder: sampleProduct, port: 0, log: () => undefined })

      try {
        const { definitions, entities } = construct.hub.read().store as { definitions: unknown[]; entities: unknown[] }
        expect([definitions.length, entities.length]).toEqual([4, 1])
      } finally {
        await construct.close()
      }
    })

    it('prints the counts of the product after the product views', async () => {
      vite.createServer.mockResolvedValue({
        listen: () => Promise.resolve(),
        httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
        close: () => Promise.resolve(),
      })
      const lines: string[] = []
      const workbench = await startWorkbench({
        model,
        product: sampleProduct,
        views,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (line) => lines.push(line),
      })
      try {
        expect(lines.slice(0, 4)).toEqual([
          `wishem: model ${model}`,
          `wishem: workbench views ${views}`,
          `wishem: product ${sampleProduct}`,
          'wishem: product: 4 component types, 1 entity',
        ])
      } finally {
        await workbench.close()
      }
    })

    it('resolves a relative --product against INIT_CWD', { timeout: 30000 }, async () => {
      const child = spawn(
        'node',
        [script, '--model', model, '--product', './product', '--views', views, '--port', '0', '--hub-port', '0'],
        { env: { ...process.env, INIT_CWD: folder }, stdio: ['ignore', 'pipe', 'pipe'] },
      )
      children.push(child)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))

      await until(
        () => text.includes('wishem: workbench at') || child.exitCode !== null,
        () => text,
      )

      expect(text).toContain(`wishem: product ${product}\n`)
    })
  })

  describe('the construct manager with a mounted product', () => {
    const SAMPLE_SCRIPTS = join(sampleProduct, '..', 'scripts')
    let product = ''
    const fakeServer = () =>
      vite.createServer.mockResolvedValue({
        listen: () => Promise.resolve(),
        httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
        close: () => Promise.resolve(),
      })
    const countOf = (store: unknown) => Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(store))?.[1])
    const SIDECAR = JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } })
    const SCRIPT_CODE = "export default { 'time/advance': () => undefined }\n"
    /**
     * Makes a folder of scripts in the test folder.
     */
    const scriptsFolder = (name: string, files: Record<string, string>) => {
      const path = join(folder, name)
      mkdirSync(path, { recursive: true })
      for (const [file, text] of Object.entries(files)) {
        writeFileSync(join(path, file), text)
      }
      return path
    }
    /**
     * The log of one workbench. `playAddress` gives the link of the product construct `play`, and rejects when the
     * construct fails. The construct manager sets the time limit of the start.
     */
    const playLog = () => {
      const lines: string[] = []
      const { promise: playAddress, resolve, reject } = Promise.withResolvers<string>()
      const log = (line: string) => {
        lines.push(line)
        const link = /construct play runs, link at (ws:\/\/\S+)/.exec(line)?.[1]
        if (link !== undefined) {
          resolve(link)
        } else if (line.includes('construct play failed:')) {
          reject(new Error(line))
        }
      }
      // An early test failure then gives no unhandled rejection.
      playAddress.catch(() => undefined)
      return { lines, log, playAddress }
    }
    const base = () => ({ model, views, viewTypes: false, port: 0, hubPort: 0 })

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
      fakeServer()
    })

    it(
      'prints the product scripts after the product, and runs a product construct whose count advances',
      {
        timeout: 30000,
      },
      async () => {
        const { lines, log, playAddress } = playLog()
        const workbench = await startWorkbench({ ...base(), product, productScripts: SAMPLE_SCRIPTS, log })
        const { link: workbenchLink, tester, reader } = await openTestLink(workbench.linkUrl)
        try {
          expect(lines.slice(0, 4)).toEqual([
            `wishem: model ${model}`,
            `wishem: workbench views ${views}`,
            `wishem: product ${product}`,
            `wishem: product scripts ${SAMPLE_SCRIPTS}`,
          ])
          expect(Object.keys(reader.read()).sort()).toEqual([
            'agent',
            'asset-files',
            'bytes',
            'changes',
            'code',
            'constructs',
            'problems',
            'product',
            'product-asset-files',
            'product-bytes',
            'product-code',
            'product-load',
            'store',
          ])

          expect(await tester.submit(constructInputs.start('play'))).toMatchObject({ ok: true })
          const viewer = await openTestLink(await playAddress)
          const first = countOf(viewer.reader.read().store)
          await vi.waitFor(
            () => {
              expect(countOf(viewer.reader.read().store)).toBeGreaterThan(first)
            },
            { timeout: 10000 },
          )
          viewer.link.close()
        } finally {
          workbenchLink.close()
          await workbench.close()
        }
      },
    )

    it('gives stopping to the link of a product construct before the workbench stops', { timeout: 30000 }, async () => {
      const { log, playAddress } = playLog()
      const workbench = await startWorkbench({ ...base(), product, productScripts: SAMPLE_SCRIPTS, log })
      const { link: workbenchLink, tester, reader } = await openTestLink(workbench.linkUrl)
      await tester.submit(constructInputs.start('play'))
      const viewer = await openTestLink(await playAddress)
      const order: string[] = []
      viewer.reader.subscribe((event: HubEvent) => event.type === 'stopping' && order.push('product'))
      reader.subscribe((event: HubEvent) => event.type === 'stopping' && order.push('workbench'))

      await workbench.close()

      expect(order).toEqual(['product', 'workbench'])
      viewer.link.close()
      workbenchLink.close()
    })

    it('gives the welcome of a started workbench the part problems as {}', { timeout: 30000 }, async () => {
      const workbench = await startWorkbench({ ...base(), log: () => undefined })
      const { link, reader } = await openTestLink(workbench.linkUrl)
      try {
        expect(reader.read().problems).toEqual({})
        expect(workbench.hub.read().problems).toEqual({})
      } finally {
        link.close()
        await workbench.close()
      }
    })

    it(
      'prints the line of onRefused when the problem list refuses the problems of a key',
      { timeout: 30000 },
      async () => {
        const lines: string[] = []
        const workbench = await startWorkbench({ ...base(), log: (line: string) => lines.push(line) })
        try {
          const construct = (await hostModule.startConstruct.mock.results.at(-1)?.value) as Awaited<
            ReturnType<typeof startConstruct>
          >
          await construct.problems?.set('probe', [{ severity: 'bogus', message: 'x', source: 'model' } as never])
          expect(lines.filter((line) => line.startsWith('wishem: the problems panel refused'))).toEqual([
            'wishem: the problems panel refused the problems of probe: The severity is not error, warning, or message.',
          ])
        } finally {
          await workbench.close()
        }
      },
    )

    it('gives the link no part constructs when no product is mounted', { timeout: 30000 }, async () => {
      const workbench = await startWorkbench({ ...base(), log: () => undefined })
      const { link, reader } = await openTestLink(workbench.linkUrl)
      try {
        expect('constructs' in reader.read()).toBe(false)
      } finally {
        link.close()
        await workbench.close()
      }
    })

    it('loads the scripts of a folder that a path names', { timeout: 30000 }, async () => {
      const path = scriptsFolder('own-scripts', { 'Thing.script.json': SIDECAR, 'Thing.ts': SCRIPT_CODE })
      const lines: string[] = []
      const workbench = await startWorkbench({
        ...base(),
        product,
        productScripts: path,
        log: (line) => lines.push(line),
      })
      await workbench.close()
      expect(lines).toContain(`wishem: product scripts ${path}`)
    })

    it('prints that the product scripts need a product, and starts nothing', { timeout: 30000 }, async () => {
      const lines: string[] = []

      await expect(
        startWorkbench({
          ...base(),
          productScripts: SAMPLE_SCRIPTS,
          log: (line) => lines.push(line),
        }),
      ).rejects.toThrow(StartError)

      expect(lines).toEqual(['wishem: --product-scripts needs --product'])
      expect(hostModule.startConstruct).not.toHaveBeenCalled()
      expect(vite.createServer).not.toHaveBeenCalled()
    })

    it('prints that the product tests need a product, and starts nothing', { timeout: 30000 }, async () => {
      const lines: string[] = []

      await expect(
        startWorkbench({ ...base(), productTests: join(folder, 'tests'), log: (line) => lines.push(line) }),
      ).rejects.toThrow(StartError)

      expect(lines).toEqual(['wishem: --product-tests needs --product'])
      expect(hostModule.startConstruct).not.toHaveBeenCalled()
      expect(vite.createServer).not.toHaveBeenCalled()
    })

    it('prints the reason, and starts nothing, when the product tests folder does not exist', async () => {
      const lines: string[] = []
      const missing = join(folder, 'missing-tests')

      await expect(
        startWorkbench({ ...base(), product, productTests: missing, log: (line) => lines.push(line) }),
      ).rejects.toThrow(StartError)

      expect(lines).toContain(`wishem: the product tests folder ${missing} does not exist`)
      expect(hostModule.startConstruct).not.toHaveBeenCalled()
    })

    it('names the option --product-tests and resolves it against INIT_CWD', () => {
      expect(OPTION_SPEC['product-tests']).toEqual({ type: 'string' })
      const before = process.env.INIT_CWD
      process.env.INIT_CWD = folder
      try {
        expect(optionsFromValues({ product: 'p', 'product-tests': './tests' }).productTests).toBe(
          resolve(folder, 'tests'),
        )
        expect(optionsFromValues({ product: 'p' }).productTests).toBeUndefined()
        expect(() => optionsFromValues({ product: 'p', 'product-tests': '' })).toThrow(
          '--product-tests must be a folder',
        )
      } finally {
        if (before === undefined) {
          delete process.env.INIT_CWD
        } else {
          process.env.INIT_CWD = before
        }
      }
    })

    it('names the option --sessions and resolves it against INIT_CWD', () => {
      expect(OPTION_SPEC.sessions).toEqual({ type: 'string' })
      const before = process.env.INIT_CWD
      process.env.INIT_CWD = folder
      try {
        expect(optionsFromValues({ sessions: './logs' }).sessions).toBe(resolve(folder, 'logs'))
        expect(optionsFromValues({}).sessions).toBeUndefined()
        expect(() => optionsFromValues({ sessions: '' })).toThrow('--sessions must be a folder')
      } finally {
        if (before === undefined) {
          delete process.env.INIT_CWD
        } else {
          process.env.INIT_CWD = before
        }
      }
    })

    it('prints the reason, and starts nothing, when the folder does not exist', { timeout: 30000 }, async () => {
      const lines: string[] = []
      const missing = join(folder, 'missing')

      await expect(
        startWorkbench({
          ...base(),
          product,
          productScripts: missing,
          log: (line) => lines.push(line),
        }),
      ).rejects.toThrow(StartError)

      expect(lines.at(-1)).toBe(`wishem: the product scripts folder ${missing} does not exist`)
      expect(vite.createServer).not.toHaveBeenCalled()
      expect(hostModule.startConstruct).not.toHaveBeenCalled()
    })

    it(
      'prints the error that names two sidecars, then starts the workbench with the problem in the part, for two scripts of one type',
      { timeout: 30000 },
      async () => {
        fakeServer()
        const path = scriptsFolder('double-scripts', {
          'One.script.json': SIDECAR,
          'One.ts': SCRIPT_CODE,
          'Two.script.json': SIDECAR,
          'Two.ts': SCRIPT_CODE,
        })
        const lines: string[] = []

        const workbench = await startWorkbench({
          ...base(),
          product,
          productScripts: path,
          log: (line) => lines.push(line),
        })

        try {
          const index = lines.findIndex((line) => line.startsWith('wishem: the product scripts are not correct: '))
          expect(index).toBeGreaterThanOrEqual(0)
          expect(lines[index]).toContain('One.script.json')
          expect(lines[index]).toContain('Two.script.json')
          expect(lines[index + 1]).toBe('wishem: the workbench starts with this problem; the problems panel shows it')
          expect(hostModule.startConstruct).toHaveBeenCalledTimes(1)
          await vi.waitFor(
            () => {
              const rows = (workbench.hub.read().problems as Record<string, { message: string; source: string }[]>)
                .scripts
              expect(rows).toHaveLength(1)
              expect(rows[0].source).toBe('script')
              expect(rows[0].message).toContain('One.script.json')
              expect(JSON.stringify(rows)).not.toContain(folder)
            },
            { timeout: 10000, interval: 25 },
          )
        } finally {
          await workbench.close()
        }
      },
    )

    it('frees the hub port when the page server cannot start', { timeout: 30000 }, async () => {
      vite.createServer.mockRejectedValue(new Error('plugin failed'))
      const servers = watchServers()

      await expect(
        startWorkbench({
          ...base(),
          product,
          productScripts: SAMPLE_SCRIPTS,
          log: () => undefined,
        }),
      ).rejects.toThrow('plugin failed')

      expect(servers.listened()).toBeGreaterThan(0)
      expect(servers.open()).toEqual([])
    })

    it(
      'prints that --product-scripts needs --product with the script, and stops with exit code 1',
      {
        timeout: 30000,
      },
      async () => {
        const run = start(['--product-scripts', SAMPLE_SCRIPTS, '--port', '0', '--hub-port', '0'])

        expect(await run.exit).toBe(1)
        expect(run.output()).toBe('wishem: --product-scripts needs --product\n')
      },
    )

    it('prints that --product-scripts must be a folder for an empty value', { timeout: 30000 }, async () => {
      const run = start(['--product', product, '--product-scripts', '', '--port', '0', '--hub-port', '0'])

      expect(await run.exit).toBe(1)
      expect(run.output()).toBe('wishem: --product-scripts must be a folder\n')
    })

    it('rejects the removed option --product-code', { timeout: 30000 }, async () => {
      const run = start(['--product', product, '--product-code', './code.mjs', '--port', '0', '--hub-port', '0'])

      expect(await run.exit).toBe(1)
      expect(run.output()).toContain("wishem: Unknown option '--product-code'")
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('resolves a relative --product-scripts against INIT_CWD', { timeout: 30000 }, async () => {
      scriptsFolder('rel-scripts', { 'Thing.script.json': SIDECAR, 'Thing.ts': SCRIPT_CODE })
      const args = ['--model', model, '--product', product, '--product-scripts', './rel-scripts', '--views', views]
      const child = spawn('node', [script, ...args, '--port', '0', '--hub-port', '0'], {
        env: { ...process.env, INIT_CWD: folder },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      children.push(child)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))

      await until(
        () => text.includes('wishem: workbench at') || child.exitCode !== null,
        () => text,
      )

      expect(text).toContain(`wishem: product scripts ${join(folder, 'rel-scripts')}\n`)
      expect(text).toContain('wishem: workbench at')
    })

    it(
      'checks the product scripts in a process that is not the script, and that process ended',
      { timeout: 30000 },
      async () => {
        const path = scriptsFolder('pid-scripts', {
          'Thing.script.json': SIDECAR,
          'Thing.ts': `console.log('pid ' + process.pid)\nexport default {}\n`,
        })
        const run = start(['--port', '0', '--hub-port', '0', '--product', product, '--product-scripts', path])
        await until(
          () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
          () => run.output(),
        )

        const lines = run.output().split('\n')
        const checks = lines.filter((line) => line.startsWith('wishem: check: pid '))
        expect(checks).toHaveLength(1)
        const id = Number(checks[0]?.slice('wishem: check: pid '.length))
        expect(id).not.toBe(run.child.pid)
        expect(() => process.kill(id, 0)).toThrow()
        expect(lines.findIndex((line) => line.startsWith('wishem: check: '))).toBeLessThan(
          lines.findIndex((line) => line.startsWith('wishem: workbench at')),
        )
      },
    )

    it(
      'prints the reason for scripts that are not correct with the script, and starts the workbench',
      { timeout: 30000 },
      async () => {
        const target = scriptsFolder('bad-scripts', {
          'Thing.script.json': JSON.stringify({ componentType: COUNTER_TYPE }),
          'Thing.ts': SCRIPT_CODE,
        })
        const run = start(['--port', '0', '--hub-port', '0', '--product', product, '--product-scripts', target])
        await until(
          () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
          () => run.output(),
        )

        expect(run.child.exitCode).toBeNull()
        expect(run.output()).toMatch(/^wishem: the product scripts are not correct: .*Thing\.script\.json/m)
        expect(run.output()).toMatch(
          /Thing\.script\.json.*\nwishem: the workbench starts with this problem; the problems panel shows it\n(.*\n)*wishem: workbench at /,
        )
      },
    )

    it(
      'stops with exit code 0 on an interrupt and closes the address of a product construct',
      {
        timeout: 40000,
      },
      async () => {
        const run = start(['--port', '0', '--hub-port', '0', '--product', product, '--product-scripts', SAMPLE_SCRIPTS])
        await until(
          () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
          () => run.output(),
        )
        const link = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1] ?? ''
        const { link: open, tester } = await openTestLink(link)
        await tester.submit(constructInputs.start('play'))
        await until(
          () => run.output().includes('construct play runs, link at'),
          () => run.output(),
        )
        const found = /construct play runs, link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())
        const port = Number(new URL(found?.[1] ?? '').port)
        expect(await refuses('127.0.0.1', port)).toBe(false)

        run.child.kill('SIGINT')

        expect(await run.exit).toBe(0)
        expect(await refuses('127.0.0.1', port)).toBe(true)
        open.close()
      },
    )
  })

  describe('the generated files of the views', () => {
    const generated = () => join(views, 'AppBar.view.gen.ts')
    const readGenerated = () => (existsSync(generated()) ? readFileSync(generated(), 'utf8') : '')
    const definition = () => join(model, 'definitions', `${APP_BAR}.json`)
    const setLabel = (label: string) => {
      writeFileSync(
        definition(),
        readFileSync(definition(), 'utf8').replace(/"label": "(?:title|heading)"/, `"label": "${label}"`),
      )
    }
    const sidecarText = () => readFileSync(join(views, 'AppBar.view.json'), 'utf8')
    const generatedLines = (run: Run) =>
      run
        .output()
        .split('\n')
        .filter((line) => line.includes('.view.gen.ts'))
    const waitFor = (check: () => boolean, run: Run) => until(check, () => run.output(), 20000)

    /**
     * Changes a label, adds a sidecar, and waits until the hub holds the new definition.
     */
    const expectNoWrites = async (link: string) => {
      expect(existsSync(generated())).toBe(false)
      writeFileSync(generated(), 'stale\n')
      setLabel('heading')
      const bare = JSON.stringify({ kind: 'react', componentType: APP_BAR })
      writeFileSync(join(views, 'Header.view.json'), bare)
      await vi.waitFor(async () => {
        expect(await readStore(link)).toContain('"heading"')
      })
      // The sidecar has no event to wait for. A short wait gives a wrong write time to happen.
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 300))

      expect(readGenerated()).toBe('stale\n')
      expect(existsSync(join(views, 'Header.view.gen.ts'))).toBe(false)
      expect(readFileSync(join(views, 'Header.view.json'), 'utf8')).toBe(bare)
    }

    it('writes the generated file when the script starts', { timeout: 30000 }, async () => {
      const { run } = await startReady()

      await waitFor(() => readGenerated().includes('readonly title: string | undefined'), run)

      await waitFor(() => run.output().includes('wishem: wrote AppBar.view.gen.ts: added title'), run)
    })

    it(
      'writes the new comment, and prints one line with no prop name, after a label changes',
      { timeout: 30000 },
      async () => {
        const { run } = await startReady()
        await waitFor(() => readGenerated().includes('readonly title'), run)
        const sidecarBefore = sidecarText()

        setLabel('heading')
        await waitFor(() => readGenerated().includes('The field "heading"'), run)

        expect(readGenerated()).toContain('readonly title: string | undefined')
        expect(readGenerated()).not.toContain('readonly heading')
        await waitFor(() => run.output().includes('wishem: changed AppBar.view.gen.ts\n'), run)
        expect(generatedLines(run).filter((line) => line.includes('changed'))).toEqual([
          'wishem: changed AppBar.view.gen.ts',
        ])
        expect(run.output()).not.toContain('added heading')
        expect(sidecarText()).toBe(sidecarBefore)
      },
    )

    it('changes no generated file and prints no line after a change to state.json', { timeout: 30000 }, async () => {
      const { run, link } = await startReady()
      await waitFor(() => readGenerated().includes('readonly title'), run)
      const stale = `${readGenerated()}// stale\n`
      writeFileSync(generated(), stale)

      const file = join(model, 'state.json')
      writeFileSync(file, readFileSync(file, 'utf8').replace('"Wishem"', '"Changed"'))
      await waitFor(() => run.output().includes('wishem: link at'), run)
      await vi.waitFor(async () => {
        expect(await readStore(link)).toContain('"Changed"')
      })
      // A later change to a label proves that the earlier change ran no generator.
      setLabel('heading')
      await waitFor(() => readGenerated().includes('The field "heading"'), run)
      await waitFor(() => run.output().includes('wishem: changed AppBar.view.gen.ts\n'), run)

      expect(generatedLines(run).filter((line) => line.includes('changed'))).toEqual([
        'wishem: changed AppBar.view.gen.ts',
      ])
    })

    it(
      'writes the prop map and the generated file of a new sidecar, with one line for the sidecar',
      { timeout: 30000 },
      async () => {
        const { run } = await startReady()
        await waitFor(() => existsSync(generated()), run)

        writeFileSync(join(views, 'Header.view.json'), JSON.stringify({ kind: 'react', componentType: APP_BAR }))

        await waitFor(() => existsSync(join(views, 'Header.view.gen.ts')), run)
        await waitFor(() => run.output().includes('wishem: wrote Header.view.gen.ts: added title, renames'), run)
        await waitFor(() => run.output().includes('wishem: changed Header.view.json: added title, renames'), run)
        expect(JSON.parse(readFileSync(join(views, 'Header.view.json'), 'utf8'))).toEqual({
          kind: 'react',
          componentType: APP_BAR,
          props: { title: TITLE, renames: 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45' },
        })
        // The write of the sidecar starts one more run. A second line would come in a short time.
        // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
        await new Promise((resolve) => setTimeout(resolve, 1000))
        expect(
          run
            .output()
            .split('\n')
            .filter((line) => line.includes('Header.view.json')),
        ).toEqual(['wishem: changed Header.view.json: added title, renames'])
      },
    )

    it(
      'writes the generated file of a sidecar that arrives before the scan of the watcher ends',
      { timeout: 40000 },
      async () => {
        const actual = await vi.importActual<typeof import('vite')>('vite')
        const held: (() => void)[] = []
        vite.createServer.mockImplementation(async (...args: Parameters<typeof actual.createServer>) => {
          const server = await actual.createServer(...args)
          const add = server.watcher.add.bind(server.watcher)
          // Hold point: the scan of the views folder starts only at the release.
          server.watcher.add = (paths) => {
            held.push(() => add(paths))
            return server.watcher
          }
          return server
        })
        const workbench = await startWorkbench({ model, views, port: 0, hubPort: 0, log: () => undefined })
        try {
          await vi.waitFor(() => {
            expect(existsSync(generated())).toBe(true)
          })
          writeFileSync(join(views, 'Header.view.json'), JSON.stringify({ kind: 'react', componentType: APP_BAR }))
          held.forEach((release) => {
            release()
          })

          await vi.waitFor(
            () => {
              expect(existsSync(join(views, 'Header.view.gen.ts'))).toBe(true)
            },
            { timeout: 15000 },
          )
        } finally {
          await workbench.close()
        }
      },
    )

    it(
      'prints the error and continues to serve the page when two labels give one name',
      { timeout: 30000 },
      async () => {
        const { run, page, link } = await startReady()
        await waitFor(() => readGenerated().includes('readonly title'), run)

        const text = JSON.parse(readFileSync(definition(), 'utf8')) as { fields: object[] }
        text.fields.push({ id: 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03', label: 'Title', type: 'string' })
        writeFileSync(definition(), JSON.stringify(text))
        // The generator reads the labels that the hub holds, so wait for the hub before the new sidecar.
        await vi.waitFor(
          async () => {
            expect(await readStore(link)).toContain('"Title"')
          },
          { timeout: 20000 },
        )
        writeFileSync(join(views, 'Header.view.json'), JSON.stringify({ kind: 'react', componentType: APP_BAR }))

        await waitFor(() => run.output().includes('wishem: error: Header.view.json:'), run)
        expect(run.output()).toContain('give the same name "title"')
        expect(readGenerated()).toContain('readonly title')
        expect((await fetch(page)).status).toBe(200)
        expect(run.child.exitCode).toBeNull()
      },
    )

    /**
     * Starts the workbench in this process and gives its hub.
     */
    const startInProcess = async () => {
      const actual = await vi.importActual<typeof import('vite')>('vite')
      vite.createServer.mockImplementation(actual.createServer)
      const startActual = hostModule.startConstruct.getMockImplementation()
      let hub: Hub | undefined
      hostModule.startConstruct.mockImplementationOnce(async (options: unknown) => {
        const construct = (await startActual?.(options)) as Awaited<ReturnType<typeof startConstruct>>
        hub = construct.hub
        return construct
      })
      const workbench = await startWorkbench({ model, views, port: 0, hubPort: 0, log: () => undefined })
      if (hub === undefined) {
        throw new Error('no hub')
      }
      return { workbench, hub }
    }

    it('does not turn the definitions into text for an input that does not change the store', async () => {
      const { workbench, hub } = await startInProcess()
      const port = hub.attach({ id: 'tester', kind: 'input' })
      const spy = vi.spyOn(JSON, 'stringify')
      try {
        await vi.waitFor(() => {
          expect(readGenerated()).toContain('readonly title')
        })
        const before = hub.read().store as { definitions: unknown }

        const result = await port.submit(
          storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'Wishem' }),
        )

        expect(result.ok).toBe(true)
        expect(hub.read().store).toBe(before)
        expect(spy.mock.calls.filter(([value]) => value === before.definitions)).toHaveLength(0)
      } finally {
        spy.mockRestore()
        await workbench.close()
      }
    })

    it(
      'writes the comment of the label again after a rewind, and does not change the sidecar',
      { timeout: 90_000 },
      async () => {
        const { workbench, hub } = await startInProcess()
        const port = hub.attach({ id: 'tester', kind: 'input' })
        try {
          await vi.waitFor(
            () => {
              expect(readGenerated()).toContain('readonly title')
            },
            { timeout: 20000 },
          )
          const before = hub.record().at(-1)?.seq ?? 0
          const sidecarBefore = sidecarText()
          setLabel('heading')
          await vi.waitFor(
            () => {
              expect(readGenerated()).toContain('The field "heading"')
            },
            { timeout: 20000 },
          )
          expect(readGenerated()).toContain('readonly title: string | undefined')

          expect((await port.submit(hubInputs.rewind(before))).ok).toBe(true)

          await vi.waitFor(
            () => {
              expect(readGenerated()).toContain('The field "title"')
            },
            { timeout: 20000 },
          )
          expect(readGenerated()).not.toContain('"heading"')
          expect(readGenerated()).toContain('readonly title: string | undefined')
          expect(sidecarText()).toBe(sidecarBefore)
        } finally {
          await workbench.close()
        }
      },
    )

    it('writes and changes no generated file with --no-view-types', { timeout: 30000 }, async () => {
      const run = start(['--port', '0', '--hub-port', '0', '--no-view-types'])
      await waitFor(() => run.output().includes('wishem: workbench at'), run)
      const link = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1] ?? ''

      await expectNoWrites(link)

      expect(generatedLines(run)).toEqual([])
    })

    it('writes and changes no generated file with viewTypes false', { timeout: 30000 }, async () => {
      const actual = await vi.importActual<typeof import('vite')>('vite')
      vite.createServer.mockImplementation(actual.createServer)
      const workbench = await startWorkbench({
        model,
        views,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      })
      try {
        await expectNoWrites(workbench.linkUrl)
      } finally {
        await workbench.close()
      }
    })
  })

  describe('the product links and the product views', () => {
    const SAMPLE_SCRIPTS = join(sampleProduct, '..', 'scripts')
    let product = ''
    let productViews = ''

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
      productViews = join(folder, 'product-views')
      cpSync(sampleViews, productViews, { recursive: true })
    })

    const startProduct = async (extra: string[] = ['--product-views', productViews]) => {
      const run = start([
        '--port',
        '0',
        '--hub-port',
        '0',
        '--product',
        product,
        '--product-scripts',
        SAMPLE_SCRIPTS,
        ...extra,
      ])
      await until(
        () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
        () => run.output(),
      )
      const page = /wishem: workbench at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(run.output())?.[1]
      if (page === undefined) {
        expect.fail(`the script stopped with no address:\n${run.output()}`)
      }
      return { run, page, socketBase: page.replace('http:', 'ws:') }
    }

    /**
     * Starts the construct `play` through the link of the workbench.
     */
    const startPlay = async (run: Run, socketBase: string) => {
      const workbench = await openTestLink(`${socketBase}link`)
      await workbench.tester.submit(constructInputs.start('play'))
      await until(
        () => run.output().includes('construct play runs, link at'),
        () => run.output(),
      )
      return workbench
    }

    const upgradeStatus = (page: string, path: string, extra: Record<string, string> = {}) =>
      new Promise<number>((resolve, reject) => {
        const url = new URL(path, page)
        const request = httpRequest(url, {
          headers: {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
            ...extra,
          },
        })
        request.on('response', (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        })
        request.on('upgrade', (response, socket) => {
          socket.destroy()
          resolve(response.statusCode ?? 0)
        })
        request.on('error', reject)
        request.end()
      })

    it(
      'gives a link at /constructs/play/link the welcome of play with the parts time and store',
      { timeout: 30000 },
      async () => {
        const { run, socketBase } = await startProduct()
        const workbench = await startPlay(run, socketBase)
        const play = await openTestLink(`${socketBase}constructs/play/link`)
        try {
          expect(Object.keys(play.reader.read()).sort()).toEqual(['bytes', 'store', 'tasks', 'time', 'update'])
          expect(JSON.stringify(play.reader.read().time)).toContain('"stepMs":50')
        } finally {
          play.link.close()
          workbench.link.close()
        }
      },
    )

    it('answers 404 for a construct that does not run', { timeout: 30000 }, async () => {
      const { page, run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      try {
        expect(await upgradeStatus(page, '/constructs/other/link')).toBe(404)
      } finally {
        workbench.link.close()
      }
    })

    it('refuses a foreign Origin at /constructs/play/link with 403', { timeout: 30000 }, async () => {
      const { page, run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      try {
        const path = '/constructs/play/link'
        expect(await upgradeStatus(page, path, { Origin: 'http://evil.example' })).toBe(403)
        expect(await upgradeStatus(page, path, { Origin: new URL(page).origin })).toBe(101)
      } finally {
        workbench.link.close()
      }
    })

    it('sends stopping and closes the connection when play stops', { timeout: 30000 }, async () => {
      const { run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      const play = await openTestLink(`${socketBase}constructs/play/link`)
      const events: string[] = []
      play.reader.subscribe((event: HubEvent) => events.push(event.type))
      const closed = new Promise<void>((resolve) => {
        play.socket.addEventListener('close', () => {
          resolve()
        })
      })
      try {
        await workbench.tester.submit(constructInputs.stop('play'))
        await closed

        expect(events).toContain('stopping')
      } finally {
        workbench.link.close()
      }
    })

    it('still passes /link to the workbench while play runs', { timeout: 30000 }, async () => {
      const { run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      try {
        expect(Object.keys(workbench.reader.read()).sort()).toEqual([
          'agent',
          'asset-files',
          'bytes',
          'changes',
          'code',
          'constructs',
          'problems',
          'product',
          'product-asset-files',
          'product-bytes',
          'product-code',
          'product-load',
          'store',
        ])
      } finally {
        workbench.link.close()
      }
    })

    it('prints the line of the product views after the line of the product scripts', { timeout: 30000 }, async () => {
      const { run } = await startProduct()

      expect(run.output()).toContain(
        `wishem: product scripts ${SAMPLE_SCRIPTS}\nwishem: product views ${productViews}\n`,
      )
    })

    it('resolves a relative --product-views against INIT_CWD', { timeout: 30000 }, async () => {
      const args = ['--model', model, '--views', views, '--port', '0', '--hub-port', '0', '--product', product]
      const child = spawn('node', [script, ...args, '--product-views', './product-views'], {
        env: { ...process.env, INIT_CWD: folder },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      children.push(child)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))

      await until(
        () => text.includes('wishem: workbench at') || child.exitCode !== null,
        () => text,
      )

      expect(text).toContain(`wishem: product views ${productViews}\n`)
    })

    it('lists the pairs of the sample product and no test file', { timeout: 30000 }, async () => {
      const { page } = await startProduct()
      const body = (await (await fetch(new URL('/@wishem/product-views.json', page))).json()) as unknown

      expect(body).toEqual({
        views: ['ClearColor', 'Count', 'Sprite'].map((name) => ({
          sidecar: `/@fs${productViews}/${name}.view.json`,
          view: `/@fs${productViews}/${name}.tsx`,
        })),
      })
      expect(JSON.stringify(body)).not.toContain('.test.tsx')
    })

    const checkQuickRestore = async (views: string, file: string) => {
      const { page } = await startProduct(['--product-views', views])
      const get = (path: string, step: string) =>
        fetch(new URL(path, page), { signal: AbortSignal.timeout(5000) }).catch((error: unknown) => {
          throw new Error(`fetch stuck at ${step}`, { cause: error })
        })
      // A page load reads the list, then the file.
      const module = async (step: string) => {
        await get('/@wishem/product-views.json', `${step}: list`)
        return (await get(`/@fs${file}`, `${step}: file`)).text()
      }
      const waitFor = async (text: string) => {
        await vi.waitFor(
          async () => {
            if (!(await module(`wait for ${text}`)).includes(text)) {
              throw new Error(`timeout: the module has no ${text}`)
            }
          },
          { timeout: 10000, interval: 10 },
        )
      }
      await waitFor('start')

      for (let cycle = 0; cycle < 8; cycle++) {
        writeFileSync(file, `export default 'edited-${String(cycle)}'\n`)
        await waitFor(`edited-${String(cycle)}`)
        writeFileSync(file, `export default 'restored-${String(cycle)}'\n`)

        expect(await module(`read restored-${String(cycle)}`)).toContain(`restored-${String(cycle)}`)
      }
    }

    it('serves the restored view file after an edit and a quick restore', { timeout: 60000 }, async () => {
      const quick = join(folder, 'quick-views')
      mkdirSync(quick)
      writeFileSync(join(quick, 'Probe.view.json'), '{}')
      const file = join(quick, 'Probe.tsx')
      writeFileSync(file, "export default 'start'\n")

      await checkQuickRestore(quick, file)
    })

    it('serves the restored view file when the views folder is a symbolic link', { timeout: 60000 }, async () => {
      // The real folder is inside the workspace, so Vite serves its files by the real path.
      const real = mkdtempSync(join(import.meta.dirname, '..', 'node_modules', '.linked-views-'))
      try {
        writeFileSync(join(real, 'Probe.view.json'), '{}')
        writeFileSync(join(real, 'Probe.tsx'), "export default 'start'\n")
        const link = join(folder, 'linked-views')
        symlinkSync(real, link)

        await checkQuickRestore(link, join(real, 'Probe.tsx'))
      } finally {
        rmSync(real, { recursive: true, force: true })
      }
    })

    it('lists no view with no option', { timeout: 30000 }, async () => {
      const { page } = await startProduct([])
      const response = await fetch(new URL('/@wishem/product-views.json', page))

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ views: [] })
    })

    it('stops with a message when the folder does not exist', { timeout: 30000 }, async () => {
      const missing = join(folder, 'missing')
      const run = start(['--port', '0', '--hub-port', '0', '--product', product, '--product-views', missing])
      const code = await run.exit

      expect(code).toBe(1)
      expect(run.output()).toContain(`wishem: the product views folder ${missing} does not exist`)
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('stops with a message when --product-views has no --product', { timeout: 30000 }, async () => {
      const run = start(['--port', '0', '--hub-port', '0', '--product-views', productViews])
      const code = await run.exit

      expect(code).toBe(1)
      expect(run.output()).toContain('wishem: --product-views needs --product')
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('sends a full reload to the HMR socket when a sidecar is added', { timeout: 30000 }, async () => {
      const { socketBase } = await startProduct()
      const socket = new WebSocket(socketBase, 'vite-hmr')
      const messages: string[] = []
      socket.addEventListener('message', (event) => messages.push(String(event.data)))
      await until(
        () => messages.some((text) => text.includes('"connected"')),
        () => messages.join('\n'),
      )
      writeFileSync(join(productViews, 'Extra.view.json'), JSON.stringify({ kind: 'react', componentType: 'ct_x' }))
      try {
        await until(
          () => messages.some((text) => text.includes('full-reload')),
          () => messages.join('\n'),
        )
      } finally {
        socket.close()
      }
    })
  })

  it('attaches the keeper of the view types as an output subsystem and closes its port on stop', async () => {
    const actual = await vi.importActual<typeof import('vite')>('vite')
    vite.createServer.mockImplementation(actual.createServer)
    const startActual = hostModule.startConstruct.getMockImplementation()
    const attached: string[] = []
    const closed: string[] = []
    hostModule.startConstruct.mockImplementationOnce(async (options: unknown) => {
      const construct = (await startActual?.(options)) as Awaited<ReturnType<typeof startConstruct>>
      const attach = construct.hub.attach.bind(construct.hub)
      construct.hub.attach = (subsystem) => {
        attached.push(`${subsystem.id}:${subsystem.kind}`)
        const port = attach(subsystem)
        const close = port.close.bind(port)
        port.close = () => {
          closed.push(subsystem.id)
          close()
        }
        return port
      }
      return construct
    })
    const workbench = await startWorkbench({ model, views, port: 0, hubPort: 0, log: () => undefined })

    expect(attached).toEqual([
      'change-runner:input',
      'change-runner-reader:output',
      'code-editor:input',
      'code-new:input',
      'agent-runner:input',
      'agent-runner-reader:output',
      'view-types:output',
    ])
    await workbench.close()

    expect(closed).toEqual([
      'view-types',
      'agent-runner',
      'agent-runner-reader',
      'code-editor',
      'code-new',
      'change-runner',
      'change-runner-reader',
    ])
  })

  describe('the prop maps of the product views', () => {
    const SAMPLE_SCRIPTS = join(sampleProduct, '..', 'scripts')
    const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
    const COUNT = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
    const GHOST = 'ct_00000000-0000-4000-8000-000000000000'
    let product = ''
    let productViews = ''

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
      productViews = join(folder, 'product-views')
      cpSync(sampleViews, productViews, { recursive: true })
    })

    const productArgs = (extra: string[] = []) => [
      '--port',
      '0',
      '--hub-port',
      '0',
      '--product',
      product,
      '--product-scripts',
      SAMPLE_SCRIPTS,
      '--product-views',
      productViews,
      ...extra,
    ]
    const startProduct = async (extra: string[] = []) => {
      const run = start(productArgs(extra))
      await until(
        () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
        () => run.output(),
      )
      const page = /wishem: workbench at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(run.output())?.[1]
      if (page === undefined) {
        expect.fail(`the script stopped with no address:\n${run.output()}`)
      }
      return { run, page }
    }
    const waitFor = (check: () => boolean, run: Run) => until(check, () => run.output(), 20000)
    const sidecar = (name: string) => join(productViews, name)
    const readJson = (name: string) => JSON.parse(readFileSync(sidecar(name), 'utf8')) as unknown
    const productLines = (run: Run, name: string) =>
      run
        .output()
        .split('\n')
        .filter((line) => line.includes(name))
    const snapshot = (dir: string) =>
      readdirSync(dir)
        .sort()
        .map((name) => [name, readFileSync(join(dir, name), 'utf8')])
    const stop = async (run: Run) => {
      run.child.kill('SIGINT')
      await until(
        () => run.child.exitCode !== null || run.child.signalCode !== null,
        () => run.output(),
        20000,
      )
    }

    it('writes the prop map of a new product sidecar, and writes no generated file', { timeout: 60000 }, async () => {
      const { run } = await startProduct()

      writeFileSync(sidecar('Hero.view.json'), JSON.stringify({ kind: 'react', componentType: COUNTER }))

      await waitFor(() => run.output().includes('wishem: product: changed Hero.view.json: added count\n'), run)
      expect(readJson('Hero.view.json')).toEqual({ kind: 'react', componentType: COUNTER, props: { count: COUNT } })
      expect(readFileSync(sidecar('Hero.view.json'), 'utf8')).toContain('\n  "props"')
      expect(readdirSync(productViews).filter((name) => name.endsWith('.view.gen.ts'))).toEqual([])
      expect(readdirSync(views).filter((name) => name.endsWith('.view.gen.ts'))).toEqual(['AppBar.view.gen.ts'])
    })

    it('writes the prop map of a sidecar when its definition arrives later', { timeout: 60000 }, async () => {
      const { run } = await startProduct()
      const bare = JSON.stringify({ kind: 'react', componentType: GHOST })

      writeFileSync(sidecar('Ghost.view.json'), bare)

      await waitFor(
        () =>
          run
            .output()
            .includes(
              `wishem: product: warning: Ghost.view.json: the component type ${GHOST} has no definition, so the prop map is not written\n`,
            ),
        run,
      )
      expect(readFileSync(sidecar('Ghost.view.json'), 'utf8')).toBe(bare)

      const counter = JSON.parse(readFileSync(join(product, 'definitions', `${COUNTER}.json`), 'utf8')) as {
        fields: { id: string }[]
      }
      writeFileSync(
        join(product, 'definitions', `${GHOST}.json`),
        JSON.stringify({
          ...counter,
          id: GHOST,
          fields: [{ ...counter.fields[0], id: 'fld_00000000-0000-4000-8000-000000000001' }],
        }),
      )

      await waitFor(() => run.output().includes('wishem: product: changed Ghost.view.json: added count\n'), run)
      expect(readJson('Ghost.view.json')).toEqual({
        kind: 'react',
        componentType: GHOST,
        props: { count: 'fld_00000000-0000-4000-8000-000000000001' },
      })
    })

    it('changes no file and names no sidecar at the start with the sample sidecars', { timeout: 60000 }, async () => {
      const before = snapshot(productViews)
      const { run, page } = await startProduct()
      // The first run ends with no line to wait for. A quiet window gives a wrong write time to happen.
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 1000))

      expect((await fetch(page)).status).toBe(200)
      expect(snapshot(productViews)).toEqual(before)
      expect(productLines(run, '.view.json')).toEqual([])
    })

    it('prints no line for a sidecar at a second start over the written maps', { timeout: 90000 }, async () => {
      const first = await startProduct()
      writeFileSync(sidecar('Hero.view.json'), JSON.stringify({ kind: 'react', componentType: COUNTER }))
      await waitFor(() => first.run.output().includes('wishem: product: changed Hero.view.json'), first.run)
      await stop(first.run)
      const before = snapshot(productViews)

      const second = await startProduct()
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 1000))

      expect(productLines(second.run, '.view.json')).toEqual([])
      expect(snapshot(productViews)).toEqual(before)
    })

    it(
      'prints an error line with the prefix and serves the page for an invalid sidecar',
      { timeout: 60000 },
      async () => {
        const { run, page } = await startProduct()

        writeFileSync(sidecar('Broken.view.json'), '{ not json')

        await waitFor(() => run.output().includes('wishem: product: error: '), run)
        expect(readFileSync(sidecar('Broken.view.json'), 'utf8')).toBe('{ not json')
        expect((await fetch(page)).status).toBe(200)
        expect(run.child.exitCode).toBeNull()
      },
    )

    it('keeps the product prop maps with --no-view-types', { timeout: 60000 }, async () => {
      const { run } = await startProduct(['--no-view-types'])

      writeFileSync(sidecar('Hero.view.json'), JSON.stringify({ kind: 'react', componentType: COUNTER }))

      await waitFor(() => run.output().includes('wishem: product: changed Hero.view.json: added count\n'), run)
      expect(readdirSync(views).filter((name) => name.endsWith('.view.gen.ts'))).toEqual([])
      expect(readdirSync(productViews).filter((name) => name.endsWith('.view.gen.ts'))).toEqual([])
    })

    describe('in this process', () => {
      const startInProcess = async (extra: Record<string, unknown>) => {
        const actual = await vi.importActual<typeof import('vite')>('vite')
        vite.createServer.mockImplementation(actual.createServer)
        const startActual = hostModule.startConstruct.getMockImplementation()
        let hub: Hub | undefined
        const ports = new Map<string, { close: ReturnType<typeof vi.fn> }>()
        hostModule.startConstruct.mockImplementationOnce(async (options: unknown) => {
          const construct = (await startActual?.(options)) as Awaited<ReturnType<typeof startConstruct>>
          hub = construct.hub
          const attach = hub.attach.bind(hub)
          hub.attach = (subsystem) => {
            const port = attach(subsystem)
            const close = vi.fn(port.close)
            ports.set(subsystem.id, { close })
            return { ...port, close }
          }
          return construct
        })
        const workbench = await startWorkbench({
          model,
          views,
          port: 0,
          hubPort: 0,
          log: () => undefined,
          ...extra,
        })
        if (hub === undefined) {
          throw new Error('no hub')
        }
        return { workbench, hub, ports }
      }

      it('attaches the output port product-view-types, and closes it on stop', { timeout: 60000 }, async () => {
        const { workbench, ports } = await startInProcess({ product, productScripts: SAMPLE_SCRIPTS, productViews })
        const port = ports.get('product-view-types')
        expect(port).toBeDefined()
        expect(port?.close).not.toHaveBeenCalled()

        await workbench.close()

        expect(port?.close).toHaveBeenCalledTimes(1)
      })

      it('attaches no output port with a product and no product views', { timeout: 60000 }, async () => {
        const { workbench, ports } = await startInProcess({ product, productScripts: SAMPLE_SCRIPTS })
        try {
          expect(ports.has('product-view-types')).toBe(false)
        } finally {
          await workbench.close()
        }
      })
    })
  })

  describe('the options cacheDir and serveFolders', () => {
    /**
     * Uses the real Vite. The lines that Vite logs go to the array that this gives, not to the console.
     */
    const useRealVite = async () => {
      const actual = await vi.importActual<typeof import('vite')>('vite')
      const logged: string[] = []
      const record = (message: string) => {
        logged.push(message)
      }
      const customLogger = {
        ...actual.createLogger('warn'),
        info: record,
        warn: record,
        warnOnce: record,
        error: record,
      }
      vite.createServer.mockImplementation((config: Parameters<typeof actual.createServer>[0]) =>
        actual.createServer({ ...config, customLogger }),
      )
      return logged
    }

    it('writes the cache of the page server in cacheDir', { timeout: 60000 }, async () => {
      await useRealVite()
      const cacheDir = join(folder, 'vite-cache')
      const workbench = await startWorkbench({
        model,
        views,
        port: 0,
        hubPort: 0,
        viewTypes: false,
        cacheDir,
        log: () => undefined,
      })
      try {
        expect((await fetch(workbench.pageUrl)).status).toBe(200)
        const entry = /<script type="module" src="([^"]+)"/.exec(await (await fetch(workbench.pageUrl)).text())?.[1]
        expect(entry).toBeDefined()
        expect((await fetch(new URL(entry as string, workbench.pageUrl))).status).toBe(200)

        // the dependency optimizer writes into cacheDir until its metadata exists
        await until(
          () => existsSync(join(cacheDir, 'deps', '_metadata.json')),
          () => `no optimized dependencies in ${cacheDir}`,
        )
        const server = (await vite.createServer.mock.results[0]?.value) as { config: { cacheDir: string } }
        expect(server.config.cacheDir).toBe(cacheDir)
      } finally {
        await workbench.close()
      }
    })

    it(
      'serves a file of a serve folder through /@fs/ and refuses a file of another folder',
      { timeout: 60000 },
      async () => {
        const logged = await useRealVite()
        const served = join(folder, 'served')
        const other = join(folder, 'other')
        mkdirSync(served)
        mkdirSync(other)
        writeFileSync(join(served, 'a.txt'), 'served text')
        writeFileSync(join(other, 'b.txt'), 'other text')
        const workbench = await startWorkbench({
          model,
          views,
          port: 0,
          hubPort: 0,
          viewTypes: false,
          serveFolders: [served],
          log: () => undefined,
        })
        try {
          const allowed = await fetch(new URL(`/@fs${join(served, 'a.txt')}?raw`, workbench.pageUrl))
          const refused = await fetch(new URL(`/@fs${join(other, 'b.txt')}?raw`, workbench.pageUrl))

          expect(allowed.status).toBe(200)
          expect(await allowed.text()).toContain('served text')
          expect(refused.status).toBe(403)
          expect(logged.filter((line) => line.includes('b.txt'))).toHaveLength(1)
        } finally {
          await workbench.close()
        }
      },
    )
  })

  describe('the option --scripts', () => {
    const baseScripts = join(import.meta.dirname, '..', '..', 'workbench', 'scripts')
    const RENAMES = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
    let scriptsCopy = ''

    /**
     * Starts the script with no `--model` and no `--views`.
     */
    const startRaw = (args: string[]): Run => {
      const child = spawn('node', [script, '--port', '0', '--hub-port', '0', '--no-view-types', ...args], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, INIT_CWD: folder },
      })
      children.push(child)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
      const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
      return { child, output: () => text, exit }
    }

    const ready = async (run: Run) => {
      await until(
        () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
        () => run.output(),
      )
      const link = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1]
      if (link === undefined) {
        expect.fail(`the script stopped with no address:\n${run.output()}`)
      }
      return link
    }

    /**
     * The names of the parts that a new client gets.
     */
    const partsOf = async (address: string) => {
      const { link, reader } = await openTestLink(address)
      const parts = Object.keys(reader.read())
      link.close()
      return parts
    }

    const stop = async (run: Run) => {
      run.child.kill('SIGINT')
      expect(await run.exit).toBe(0)
    }

    beforeEach(() => {
      scriptsCopy = join(folder, 'scripts')
      cpSync(baseScripts, scriptsCopy, { recursive: true })
    })

    it('runs the scripts of the base workbench with no option', { timeout: 40000 }, async () => {
      const run = startRaw([])
      const address = await ready(run)

      expect(run.output()).toMatch(
        new RegExp(
          `^wishem: model \\S+\\nwishem: scripts ${baseScripts.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\nwishem: workbench scripts run in the process \\d+\\nwishem: link at `,
        ),
      )
      const parts = await partsOf(address)
      expect(parts).toContain('update')
      expect(parts).toContain('store')
      expect(parts).not.toContain('time')
      await stop(run)
    })

    it('runs no script with --model and no --scripts', { timeout: 40000 }, async () => {
      const run = startRaw(['--model', model])
      const address = await ready(run)

      expect(run.output()).not.toContain('wishem: scripts')
      expect(await partsOf(address)).not.toContain('update')
      await stop(run)
    })

    it('runs the scripts of a copy', { timeout: 40000 }, async () => {
      const run = startRaw(['--model', model, '--scripts', scriptsCopy])
      const address = await ready(run)

      expect(run.output()).toContain(`wishem: scripts ${scriptsCopy}\n`)
      const { link, tester, reader } = await openTestLink(address)
      try {
        const result = await tester.submit(
          storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'Renamed' }),
        )
        expect(result.ok).toBe(true)
        expect(JSON.stringify(reader.read().store)).toContain(`"${RENAMES}":1`)
      } finally {
        link.close()
      }
      await stop(run)
    })

    it('runs no script with --no-scripts', { timeout: 40000 }, async () => {
      const run = startRaw(['--no-scripts'])
      const address = await ready(run)

      expect(run.output()).not.toContain('wishem: scripts')
      expect(run.output()).not.toContain('workbench scripts run')
      expect(await partsOf(address)).not.toContain('update')
      await stop(run)
    })

    it('refuses --scripts and --no-scripts together', { timeout: 30000 }, async () => {
      const run = startRaw(['--model', model, '--scripts', './s', '--no-scripts'])

      expect(await run.exit).not.toBe(0)
      expect(run.output()).toContain('wishem: --scripts and --no-scripts cannot be used together')
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('names a scripts folder that does not exist, and serves no page', { timeout: 30000 }, async () => {
      const run = startRaw(['--model', model, '--scripts', './missing'])

      expect(await run.exit).not.toBe(0)
      expect(run.output()).toContain(`wishem: the scripts folder ${join(folder, 'missing')} does not exist`)
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('prints the line that a script writes after wishem: scripts:', { timeout: 40000 }, async () => {
      writeFileSync(
        join(scriptsCopy, 'AppBar.ts'),
        "export default { start: () => { console.log('hello'); return undefined } }\n",
      )
      const run = startRaw(['--model', model, '--scripts', scriptsCopy])
      await ready(run)

      expect(run.output()).toContain('wishem: scripts: hello\n')
      await stop(run)
    })
  })

  it('has a start script that names an existing file', () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>
    }

    expect(manifest.scripts.start).toBe('exec node scripts/start.ts')
    expect(existsSync(script)).toBe(true)
  })

  it('starts nothing when another module imports the script', { timeout: 30000 }, () => {
    const result = spawnSync('node', ['--input-type=module', '-e', 'await import(process.env.START_SCRIPT)'], {
      env: { ...process.env, START_SCRIPT: script },
      encoding: 'utf8',
      timeout: 20000,
    })

    expect(result.status).toBe(0)
    expect(result.stdout + result.stderr).toBe('')
  })
})
