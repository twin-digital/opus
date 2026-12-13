import { createServer } from 'node:http'
import type { FSWatcher, PathLike } from 'node:fs'
import { readFileSync, watch } from 'node:fs'
import { chmod, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { connect } from 'node:net'
import type { AddressInfo } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import path from 'node:path'
import { ModelError, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, LinkRefusedError, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, ModelSubsystem, Port, RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { attachModelFolderStorage, FILES_ID } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { serveHub } from './serve-hub.js'
import {
  DEFAULT_PORT,
  PRODUCT_FILES_ID,
  PRODUCT_FILES_WRITER_ID,
  PRODUCT_ID,
  startConstruct,
} from './start-construct.js'
import type { Construct, ConstructOptions } from './start-construct.js'
import { cid, comp } from './test/components.js'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, watch: vi.fn(actual.watch) }
})

vi.mock('@thrashplay/wishem-hub', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@thrashplay/wishem-hub')>()
  return { ...actual, createHub: vi.fn(actual.createHub) }
})

vi.mock('./model-folder-storage.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./model-folder-storage.js')>()
  return { ...actual, attachModelFolderStorage: vi.fn(actual.attachModelFolderStorage) }
})

vi.mock('./serve-hub.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./serve-hub.js')>()
  return { ...actual, serveHub: vi.fn(actual.serveHub) }
})

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const actualReadModelFolder = (await vi.importActual<typeof import('./read-model-folder.js')>('./read-model-folder.js'))
  .readModelFolder
const actualCreateHub = (await vi.importActual<typeof import('@thrashplay/wishem-hub')>('@thrashplay/wishem-hub'))
  .createHub
const actualWatch = (await vi.importActual<typeof import('node:fs')>('node:fs')).watch

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

// eslint-disable-next-line wishem/no-fixed-wait -- a quiet window, a time limit, or time for a request that has no event
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const eventually = async (check: () => boolean | Promise<boolean>, ms = 10_000) => {
  await vi.waitFor(
    async () => {
      if (!(await check())) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 20 },
  )
}

const definition = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }
const state = (title: string) => ({ entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: title })] }] })

/**
 * Gives a port that no program uses now.
 */
const freePort = async () => {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const { port } = probe.address() as AddressInfo
  await new Promise<void>((resolve) =>
    probe.close(() => {
      resolve()
    }),
  )
  return port
}

const canListen = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => {
      resolve(false)
    })
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolve(true)
      })
    })
  })

describe('startConstruct', () => {
  let folder: string
  let lines: string[]
  let construct: Construct | undefined
  let sockets: WebSocket[]
  let links: RemoteLink[]
  const locked: string[] = []
  const rootCannotLock = process.getuid?.() === 0

  const start = async (options: { port?: number } = {}) => {
    construct = await startConstruct({ folder, port: 0, log: (line) => lines.push(line), ...options })
    return construct
  }

  const open = async (target: Construct, id: string) => {
    const socket = new WebSocket(target.linkUrl)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'output' }])
    links.push(link)
    return link
  }

  beforeEach(async () => {
    lines = []
    sockets = []
    links = []
    locked.length = 0
    construct = undefined
    vi.mocked(createHub).mockClear()
    vi.mocked(watch).mockReset()
    vi.mocked(watch).mockImplementation(actualWatch)
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-construct-'))
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Wishem')))
  })

  afterEach(async () => {
    links.forEach((link) => {
      link.close()
    })
    sockets.forEach((socket) => {
      socket.terminate()
    })
    await construct?.close()
    await Promise.all(locked.splice(0).map((target) => chmod(target, 0o755)))
    await rm(folder, { recursive: true, force: true })
  })

  describe('The model folder holds an asset', () => {
    const A = 'a_5b3f9c2d-7e41-4a86-9d0c-1f2e3a4b5c6d'
    const withAsset = {
      ...state('Wishem'),
      assets: [{ id: A, enabled: true, components: [comp(A, CT, { [FLD]: 'x' })] }],
    }

    it('starts with the asset in the store, and names it in the line of a corrected model', async () => {
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(withAsset))
      const started = await start()
      expect((started.hub.read().store as Model).assets).toHaveLength(1)

      await writeFile(path.join(folder, 'state.json'), 'not json')
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(withAsset))
      await eventually(() => lines.includes('wishem: the model is correct: 1 component type, 1 entity, 1 asset'))
    })
  })

  describe('The server is local', () => {
    it('opens a link for a program on the same computer', async () => {
      const started = await start()
      const link = await open(started, 'page-a')
      const part = link.ports['page-a'].read().store as Model
      expect(part.definitions).toHaveLength(1)
      expect((started.hub.read().store as Model).entities).toHaveLength(1)
    })

    it('listens only on the loopback address', async () => {
      const started = await start()
      const address = new URL(started.url)
      expect(address.hostname).toBe('127.0.0.1')
      const other = await new Promise<string>((resolve) => {
        const socket = new WebSocket(`ws://127.0.0.2:${address.port}/link`)
        socket.on('open', () => {
          resolve('open')
        })
        socket.on('error', () => {
          resolve('refused')
        })
      })
      expect(other).toBe('refused')
      const external = Object.values(networkInterfaces())
        .flat()
        .find((item) => item?.family === 'IPv4' && !item.internal)
      if (external === undefined) {
        return
      }
      const outcome = await new Promise<string>((resolve) => {
        const socket = new WebSocket(`ws://${external.address}:${address.port}/link`)
        socket.on('open', () => {
          resolve('open')
        })
        socket.on('error', () => {
          resolve('refused')
        })
      })
      expect(outcome).toBe('refused')
    })
  })

  describe('The link refuses tasks/restore', () => {
    it.each(['page-input', 'task-storage'])('refuses it for a client with the ID %s', async (id) => {
      let applied = 0
      const subsystem: ModelSubsystem<number> = {
        id: 'tasks',
        inputs: ['tasks/restore'],
        initial: 0,
        apply: (part) => {
          applied += 1
          return part
        },
      }
      construct = await startConstruct({ folder, port: 0, log: (line) => lines.push(line), subsystems: [subsystem] })
      const socket = new WebSocket(construct.linkUrl)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'input' }])
      links.push(link)
      const result = await link.ports[id].submit({ type: 'tasks/restore', payload: { facts: {} } })
      expect(result).toEqual({
        ok: false,
        reason: 'not-permitted',
        problems: [{ message: 'The link does not permit the input tasks/restore.' }],
      })
      expect(construct.hub.record()).toEqual([])
      expect(applied).toBe(0)
    })
  })

  describe('The server stops each link cleanly', () => {
    it('sends stopping, closes the link, and frees the port', async () => {
      const port = await freePort()
      const started = await start({ port })
      const link = await open(started, 'page-a')
      const events: HubEvent[] = []
      link.ports['page-a'].subscribe((event) => events.push(event))
      await started.close()
      await link.closed
      expect(events.map(({ type }) => type)).toContain('stopping')
      expect(await canListen(port)).toBe(true)
    })

    it('refuses a hello after the hub stopped and before the port is released', async () => {
      const started = await start()
      started.hub.stop()
      await expect(open(started, 'page-a')).rejects.toSatisfy(
        (error: unknown) => error instanceof LinkRefusedError && error.reason === 'stopped',
      )
    })

    it('refuses a client that connects during close()', async () => {
      const started = await start()
      const closing = started.close()
      expect(started.hub.status).toBe('stopped')
      const outcome = await open(started, 'page-a').then(
        () => 'opened',
        (error: unknown) => (error instanceof LinkRefusedError ? error.reason : 'connection refused'),
      )
      await closing
      expect(['stopped', 'connection refused']).toContain(outcome)
    })

    it('closes an HTTP connection that sends a partial request without a wait', async () => {
      const started = await start()
      const client = connect(Number(new URL(started.url).port), '127.0.0.1')
      await new Promise<void>((resolve) => client.once('connect', resolve))
      client.on('error', () => undefined)
      client.write('GET /x HTTP/1.1\r\nHost: 127.0.0.1\r\n')
      await pause(50)
      const outcome = await Promise.race([started.close().then(() => 'closed'), pause(1500).then(() => 'waiting')])
      client.destroy()
      expect(outcome).toBe('closed')
    })

    it('closes the connection of a link with a close frame', async () => {
      const started = await start()
      const socket = new WebSocket(started.linkUrl)
      sockets.push(socket)
      const code = new Promise<number>((resolve) => socket.once('close', resolve))
      await new Promise<void>((resolve) => socket.once('open', resolve))
      await started.close()
      expect(await code).not.toBe(1006)
    })

    it('writes an input that arrives directly before close()', async () => {
      const started = await start()
      const sender = started.hub.attach({ id: 'sender', kind: 'input' })
      await sender.submit({
        type: 'store/set-field',
        payload: { component: cid(E, CT), field: FLD, value: 'Last words' },
      })
      await started.close()
      const text = await readFile(path.join(folder, 'state.json'), 'utf8')
      expect(text).toContain('Last words')
    })

    it('gives the same promise for each call of close()', async () => {
      const started = await start()
      const one = started.close()
      expect(started.close()).toBe(one)
      await one
      await started.close()
    })
  })

  it('puts back the state.json that a crash moved aside, before the first read', async () => {
    await rename(path.join(folder, 'state.json'), path.join(folder, '.state.json.1a2b3c4d.wishem-old'))
    const target = await start()
    expect(readFileSync(path.join(folder, 'state.json'), 'utf8')).toBe(JSON.stringify(state('Wishem')))
    expect((target.hub.read().store as Model).entities).toHaveLength(1)
    expect(lines.some((line) => line.endsWith('was put back: a write of it did not end'))).toBe(true)
  })

  it('rejects with a ModelError whose problems name their files', async () => {
    await writeFile(path.join(folder, 'state.json'), JSON.stringify({ entities: [{ id: 'bad' }] }))
    const error: unknown = await start().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ModelError)
    const problems = (error as ModelError).problems
    expect(problems.length).toBeGreaterThan(0)
    expect(problems.every((problem) => problem.source === 'state.json')).toBe(true)
    expect(vi.mocked(watch)).not.toHaveBeenCalled()
    expect(vi.mocked(createHub)).not.toHaveBeenCalled()
  })

  it('rejects when a file is not valid JSON, and names the file', async () => {
    await writeFile(path.join(folder, 'state.json'), '{ "entities": [')
    const error: unknown = await start().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems[0]?.source).toBe('state.json')
  })

  it('rejects for a port in use, and leaves no watch and no subsystem', async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const { port } = blocker.address() as AddressInfo
    try {
      await expect(start({ port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
      expect(vi.mocked(watch)).not.toHaveBeenCalled()
      const hub = vi.mocked(createHub).mock.results[0]?.value as Hub
      expect(hub.status).toBe('created')
      expect(() => {
        hub.attach({ id: FILES_ID, kind: 'input' }).close()
      }).not.toThrow()
    } finally {
      await new Promise<void>((resolve) =>
        blocker.close(() => {
          resolve()
        }),
      )
    }
  })

  it('stops the hub and closes the server when the watch cannot start', async () => {
    const port = await freePort()
    vi.mocked(watch).mockImplementation(() => {
      throw new Error('no watch')
    })
    const actual = await vi.importActual<typeof import('./serve-hub.js')>('./serve-hub.js')
    let statusAtClose: string | undefined
    vi.mocked(serveHub).mockImplementationOnce(async (hub, serveOptions) => {
      const server = await actual.serveHub(hub, serveOptions)
      return {
        ...server,
        close: () => {
          statusAtClose = hub.status
          return server.close()
        },
      }
    })
    await expect(start({ port })).rejects.toThrow('no watch')
    const hub = vi.mocked(createHub).mock.results[0]?.value as Hub
    expect(statusAtClose).toBe('stopped')
    expect(hub.status).toBe('stopped')
    expect(await canListen(port)).toBe(true)
  })

  it('prints to the terminal when no log function is given', async () => {
    const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    await writeFile(
      path.join(folder, 'definitions', 'other.json'),
      JSON.stringify({ id: other, label: 'AppBar', fields: [] }),
    )
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try {
      construct = await startConstruct({ folder, port: 0 })
      expect(spy.mock.calls.some(([line]) => String(line).includes('warning'))).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })

  it('gives url and linkUrl with the port that the system selected', async () => {
    const started = await start()
    const { port } = new URL(started.url)
    expect(Number(port)).toBeGreaterThan(0)
    expect(started.url).toBe(`http://127.0.0.1:${port}`)
    expect(started.linkUrl).toBe(`ws://127.0.0.1:${port}/link`)
  })

  it('prints the failure of a listener', async () => {
    const started = await start()
    expect(started.hub.status).toBe('running')
    expect(lines.filter((line) => line.includes('a listener failed'))).toEqual([])
    started.hub.attach({ id: 'bad-listener', kind: 'output' }).subscribe(() => {
      throw new Error('listener boom')
    })
    await started.hub.attach({ id: 'sender', kind: 'input' }).submit({
      type: 'store/set-field',
      payload: { component: cid(E, CT), field: FLD, value: 'x' },
    })
    expect(lines).toContain('wishem: a listener failed: listener boom')
  })

  it('prints the warning of the first model once, and not again when nothing changes', async () => {
    const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    await writeFile(
      path.join(folder, 'definitions', 'other.json'),
      JSON.stringify({ id: other, label: 'AppBar', fields: [] }),
    )
    await start()
    expect(lines.filter((line) => line.includes('warning'))).toHaveLength(1)
    const line = lines.find((entry) => entry.includes('warning'))
    expect(line?.startsWith('wishem: warning in definitions/other.json:')).toBe(true)
    expect(line).toContain('have the same label "AppBar"')
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(lines.filter((line) => line.includes('warning'))).toHaveLength(1)
  })

  it('sends a hand edit of a file to a client of the link in less than 2 seconds', async () => {
    const started = await start()
    const link = await open(started, 'page-a')
    const port = link.ports['page-a']
    let seen = false
    port.subscribe((event) => {
      if (event.type === 'applied') {
        const entity = (port.read().store as Model).entities[0]
        seen = entity.components[0].fields[FLD] === 'By hand'
      }
    })
    const begin = Date.now()
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('By hand')))
    await eventually(() => seen)
    expect(Date.now() - begin).toBeLessThan(2000)
  })

  it.skipIf(rootCannotLock)(
    'starts again from a folder that cannot hold a new component type that a client added with an entity',
    async () => {
      const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
      const field = 'fld_1d2e3f40-5a6b-4c7d-8e9f-a0b1c2d3e4f5'
      await chmod(path.join(folder, 'definitions'), 0o555)
      locked.push(path.join(folder, 'definitions'))
      const first = await start()
      const socket = new WebSocket(first.linkUrl)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [
        { id: 'page-a', kind: 'input' },
      ])
      links.push(link)
      const model: Model = {
        definitions: [definition, { id: other, label: 'Card', fields: [{ id: field, label: 'text', type: 'string' }] }],
        entities: [
          ...(first.hub.read().store as Model).entities,
          {
            id: 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6',
            enabled: true,
            components: [comp('e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6', other, { [field]: 'x' })],
          },
        ],
      } as Model
      const outcome = await link.ports['page-a'].submit({ type: 'store/replace-model', payload: { model } })
      expect(outcome.ok).toBe(true)
      await first.close()
      expect(lines.some((line) => line.includes('state.json is not written'))).toBe(true)
      expect(lines.some((line) => line.includes('does not hold the last changes of the store'))).toBe(true)
      const again = await start()
      expect((again.hub.read().store as Model).definitions).toHaveLength(1)
    },
  )

  it('writes the definition file and the entity of a component type that a client added, and starts again', async () => {
    const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    const field = 'fld_1d2e3f40-5a6b-4c7d-8e9f-a0b1c2d3e4f5'
    const first = await start()
    const socket = new WebSocket(first.linkUrl)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [
      { id: 'page-a', kind: 'input' },
    ])
    links.push(link)
    const model: Model = {
      definitions: [definition, { id: other, label: 'Card', fields: [{ id: field, label: 'text', type: 'string' }] }],
      entities: [
        ...(first.hub.read().store as Model).entities,
        {
          id: 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6',
          enabled: true,
          components: [comp('e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6', other, { [field]: 'x' })],
        },
      ],
    } as Model
    const outcome = await link.ports['page-a'].submit({ type: 'store/replace-model', payload: { model } })
    expect(outcome.ok).toBe(true)
    await eventually(async () => (await readFile(path.join(folder, 'state.json'), 'utf8')).includes('"x"'))
    await first.close()
    expect(lines.some((line) => line.includes('state.json is not written'))).toBe(false)
    expect(lines.some((line) => line.includes('does not hold the last changes of the store'))).toBe(false)
    const again = await start()
    expect((again.hub.read().store as Model).definitions).toHaveLength(2)
    expect((again.hub.read().store as Model).entities).toHaveLength(2)
  })

  it('runs the example of the README', async () => {
    const { startConstruct: fromPackage } = await import('./index.js')
    const example = async (model: string) => {
      const running = await fromPackage({ folder: model, port: 0, log: () => undefined })
      const result = { link: running.linkUrl, store: running.hub.read().store }
      await running.close()
      return result
    }
    const result = await example(folder)
    expect(result.link).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    expect((result.store as Model).entities).toHaveLength(1)
  })
})

describe('startConstruct with more model subsystems', () => {
  let folder: string
  let productFolder: string
  let construct: Construct | undefined

  const extra: ModelSubsystem<{ n: number }> = {
    id: 'extra',
    inputs: ['extra/add'],
    initial: { n: 0 },
    apply: (part) => ({ n: part.n + 1 }),
  }

  const start = async (options: Partial<ConstructOptions> = {}) => {
    construct = await startConstruct({ folder, port: 0, log: () => undefined, ...options })
    return construct
  }

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-construct-'))
    productFolder = await mkdtemp(path.join(tmpdir(), 'wishem-construct-product-'))
    for (const target of [folder, productFolder]) {
      await mkdir(path.join(target, 'definitions'))
      await writeFile(path.join(target, 'definitions', `${CT}.json`), JSON.stringify(definition))
      await writeFile(path.join(target, 'state.json'), JSON.stringify(state('Wishem')))
    }
  })

  afterEach(async () => {
    await construct?.close()
    construct = undefined
    await rm(folder, { recursive: true, force: true })
    await rm(productFolder, { recursive: true, force: true })
  })

  it('puts the parts store and extra in this order', async () => {
    const started = await start({ subsystems: [extra] })
    expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files', 'extra'])
  })

  it('puts the parts store, product, and extra in this order', async () => {
    const started = await start({ subsystems: [extra], product: productFolder })
    expect(Object.keys(started.hub.read())).toEqual([
      'bytes',
      'store',
      'asset-files',
      'product-bytes',
      'product',
      'product-asset-files',
      'extra',
    ])
  })

  it('applies an input of a type that the subsystem declares', async () => {
    const started = await start({ subsystems: [extra] })
    const port = started.hub.attach({ id: 'client', kind: 'input' })
    expect(await port.submit({ type: 'extra/add' })).toEqual({ ok: true, seq: 1 })
    expect(started.hub.read().extra).toEqual({ n: 1 })
  })

  it('rejects a subsystem with the ID store, and the port is free', async () => {
    const port = await freePort()
    const clash: ModelSubsystem<null> = { id: 'store', inputs: ['clash/go'], initial: null, apply: () => null }
    await expect(start({ subsystems: [clash], port })).rejects.toThrow('is in use')
    expect(await canListen(port)).toBe(true)
  })

  it('rejects a subsystem with the ID product when the construct mounts a product', async () => {
    const clash: ModelSubsystem<null> = { id: PRODUCT_ID, inputs: ['clash/go'], initial: null, apply: () => null }
    await expect(start({ subsystems: [clash], product: productFolder })).rejects.toThrow('is in use')
  })

  it('puts the parts of two subsystems in the order of the list', async () => {
    const second: ModelSubsystem<{ n: number }> = { ...extra, id: 'second', inputs: ['second/add'] }
    const started = await start({ subsystems: [extra, second] })
    expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files', 'extra', 'second'])
  })

  it('applies the inputs of each subsystem of the list', async () => {
    const second: ModelSubsystem<{ n: number }> = { ...extra, id: 'second', inputs: ['second/add'] }
    const started = await start({ subsystems: [extra, second] })
    const port = started.hub.attach({ id: 'client', kind: 'input' })
    await port.submit({ type: 'second/add' })
    await port.submit({ type: 'second/add' })
    await port.submit({ type: 'extra/add' })
    expect(started.hub.read()).toMatchObject({ extra: { n: 1 }, second: { n: 2 } })
  })

  it('gives the same joined state as before with no option', async () => {
    const started = await start()
    expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files'])
  })
})

describe('startConstruct with a product', () => {
  const COLOR_CT = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
  const COLOR_FLD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
  const COUNTER_CT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
  const COUNT_FLD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
  const PRODUCT_E = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'

  const colorDefinition = {
    id: COLOR_CT,
    label: 'Color',
    fields: [{ id: COLOR_FLD, label: 'value', type: 'string' }],
  }
  const counterDefinition = (label: string) => ({
    id: COUNTER_CT,
    label,
    fields: [{ id: COUNT_FLD, label: 'count', type: 'string' }],
  })
  const productState = (count: string) => ({
    entities: [
      {
        id: PRODUCT_E,
        enabled: true,
        components: [
          comp(PRODUCT_E, COLOR_CT, { [COLOR_FLD]: '#1d4ed8' }),
          comp(PRODUCT_E, COUNTER_CT, { [COUNT_FLD]: count }),
        ],
      },
    ],
  })

  let folder: string
  let productFolder: string
  let lines: string[]
  let construct: Construct | undefined
  const locked: string[] = []
  const rootCannotLock = process.getuid?.() === 0
  /**
   * Makes the `definitions` folder of the product that cannot be written.
   */
  const lockProductDefinitions = async () => {
    const definitions = path.join(productFolder, 'definitions')
    await chmod(definitions, 0o555)
    locked.push(definitions)
  }

  const writeModel = async (target: string, definitions: object[], stateValue: object) => {
    await mkdir(path.join(target, 'definitions'), { recursive: true })
    for (const item of definitions) {
      await writeFile(path.join(target, 'definitions', `${(item as { id: string }).id}.json`), JSON.stringify(item))
    }
    await writeFile(path.join(target, 'state.json'), JSON.stringify(stateValue))
  }

  /**
   * The order of the file events, the starts of the reads, and the idle states of the storage subsystems.
   */
  let sequence = 0
  const delivered = new Map<string, number>()
  const readStarts = new Map<string, number[]>()
  const lastIdle = new Map<string, number>()
  let canaries = 0

  const recordingRead: typeof actualReadModelFolder = (target) => {
    const starts = readStarts.get(target) ?? []
    starts.push(++sequence)
    readStarts.set(target, starts)
    return actualReadModelFolder(target)
  }

  const recordingWatch = ((target: string, options: unknown, listener: (event: string, name: string | null) => void) =>
    actualWatch(target, options as { recursive: false }, (event, name) => {
      if (typeof name === 'string') {
        delivered.set(name, ++sequence)
      }
      listener(event, name)
    })) as typeof actualWatch

  /**
   * Waits until the storage subsystems handled all file events that happened before the call. A new file in each model
   * folder is the last event. The wait ends when a read that started after the event ended, with no job left.
   */
  const settled = async (...targets: { folder: string; store: 'store' | 'product' }[]) => {
    await Promise.all(
      targets.map(async (target) => {
        const name = `canary-${String(++canaries)}.tmp`
        await writeFile(path.join(target.folder, name), '')
        await eventually(() => {
          const arrived = delivered.get(name)
          const start =
            arrived === undefined ? undefined : readStarts.get(target.folder)?.find((value) => value > arrived)
          return start !== undefined && (lastIdle.get(target.store) ?? 0) > start
        })
      }),
    )
  }
  const WORKBENCH = () => ({ folder, store: 'store' as const })
  const PRODUCT = () => ({ folder: productFolder, store: 'product' as const })

  const start = async (
    options: Partial<
      Pick<ConstructOptions, 'folder' | 'port' | 'product' | 'onWatchError' | 'wrapProduct' | 'onStorageIdle'>
    > = {},
  ) => {
    construct = await startConstruct({
      folder,
      product: productFolder,
      port: 0,
      log: (line) => lines.push(line),
      ...options,
      onStorageIdle: (store) => {
        lastIdle.set(store, ++sequence)
        options.onStorageIdle?.(store)
      },
    })
    return construct
  }

  const part = (target: Construct, id: string) => target.hub.read()[id] as Model
  const count = (target: Construct) =>
    part(target, 'product').entities[0]?.components.find((component) => component.type === COUNTER_CT)?.fields[
      COUNT_FLD
    ]
  const workbenchTitle = (target: Construct) =>
    part(target, 'store').entities[0]?.components.find((component) => component.type === CT)?.fields[FLD]
  const fileHas = async (target: string, text: string) =>
    (await readFile(path.join(target, 'state.json'), 'utf8')).includes(text)
  const client = (target: Construct) => target.hub.attach({ id: 'client', kind: 'input' })
  const setCount = (port: Port, value: string) =>
    port.submit(storeInputs('product').setField({ component: cid(PRODUCT_E, COUNTER_CT), field: COUNT_FLD, value }))
  const setTitle = (port: Port, value: string) =>
    port.submit(storeInputs().setField({ component: cid(E, CT), field: FLD, value }))
  const relabelProduct = (target: Construct, port: Port) =>
    port.submit(
      storeInputs('product').replaceModel({
        definitions: [colorDefinition, counterDefinition('Renamed')],
        entities: part(target, 'product').entities,
      } as Model),
    )
  const productFile = () => path.join(productFolder, 'state.json')

  /**
   * Records the ID of each port that the hub gives out, each time that the port closes.
   */
  const trackClosedPorts = () => {
    const closed: string[] = []
    vi.mocked(createHub).mockImplementationOnce((options) => {
      const hub = actualCreateHub(options)
      const attach = hub.attach.bind(hub)
      hub.attach = (request: Parameters<Hub['attach']>[0]) => {
        const port = attach(request)
        const close = port.close.bind(port)
        port.close = () => {
          closed.push(request.id)
          close()
        }
        return port
      }
      return hub
    })
    return closed
  }
  const STORAGE_IDS = [
    FILES_ID,
    'files-writer',
    'store-picture-history',
    PRODUCT_FILES_ID,
    PRODUCT_FILES_WRITER_ID,
    'product-picture-history',
  ].sort()

  beforeEach(async () => {
    lines = []
    construct = undefined
    vi.mocked(createHub).mockClear()
    vi.mocked(watch).mockReset()
    vi.mocked(watch).mockImplementation(recordingWatch)
    vi.mocked(readModelFolder).mockReset()
    vi.mocked(readModelFolder).mockImplementation(recordingRead)
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-construct-'))
    productFolder = await mkdtemp(path.join(tmpdir(), 'wishem-product-'))
    await writeModel(folder, [definition], state('Wishem'))
    await writeModel(productFolder, [colorDefinition, counterDefinition('Counter')], productState('0'))
  })

  afterEach(async () => {
    await construct?.close()
    vi.mocked(readModelFolder).mockImplementation(actualReadModelFolder)
    await Promise.all(locked.splice(0).map((target) => chmod(target, 0o755)))
    await rm(folder, { recursive: true, force: true })
    await rm(productFolder, { recursive: true, force: true })
  })

  describe('The warnings of the workbench model use the product model', () => {
    const GEN = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const TARGET = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
    const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
    const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
    const SPRITE_ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
    const NONE = 'c_00000000-0000-4000-8000-000000000000'
    const generator = {
      id: GEN,
      label: 'Generator',
      fields: [{ id: TARGET, label: 'target', type: 'component', requires: [{ name: 'image', type: 'bytes' }] }],
    }
    const spriteType = {
      id: SPRITE,
      label: 'Sprite',
      fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }],
    }
    const spriteState = {
      entities: [],
      assets: [
        {
          id: SPRITE_ASSET,
          enabled: true,
          components: [{ id: SPRITE_COMPONENT, type: SPRITE, enabled: true, fields: {} }],
        },
      ],
    }
    const generatorState = (owner: string, value: string) => ({
      entities: [{ id: owner, enabled: true, components: [comp(owner, GEN, { [TARGET]: value })] }],
    })
    const warnings = () => lines.filter((line) => line.includes('warning'))
    /**
     * Writes a file in one step: a temporary file in the same folder, and a rename.
     */
    const replaceFile = async (file: string, content: string) => {
      await writeFile(`${file}.part`, content)
      await rename(`${file}.part`, file)
    }

    it('prints no warning for a valid reference into the product', async () => {
      await writeModel(folder, [generator], generatorState(E, SPRITE_COMPONENT))
      await writeModel(productFolder, [spriteType], spriteState)
      await start()
      expect(warnings()).toEqual([])
    })

    it('prints one warning that names the entity, the field, and the ID for a reference that is not valid', async () => {
      await writeModel(folder, [generator], generatorState(E, NONE))
      await writeModel(productFolder, [spriteType], spriteState)
      await start()
      const text = JSON.stringify(generatorState(E, NONE))
      expect(warnings()).toEqual([
        `wishem: warning in state.json:1:${String(text.indexOf(`"${NONE}"`) + 1)}: Entity ${E} has the field "target" of "Generator", which refers to the component "${NONE}", and no component has that ID`,
      ])
    })

    it('prints one warning that names the product file for a product value that names a workbench component', async () => {
      await writeModel(folder, [generator], generatorState(E, NONE))
      const workbenchComponent = cid(E, GEN)
      await writeModel(productFolder, [generator], generatorState(PRODUCT_E, workbenchComponent))
      await start()
      const productWarnings = warnings().filter((line) => line.includes(productFile()))
      expect(productWarnings).toHaveLength(1)
      expect(productWarnings[0]).toContain(`"${workbenchComponent}"`)
    })

    describe('A hand edit of the product folder', () => {
      it('gives the storage of the product no targets', async () => {
        const workbenchComponent = cid(E, GEN)
        await writeModel(folder, [generator], generatorState(E, SPRITE_COMPONENT))
        await writeModel(productFolder, [generator, spriteType], {
          entities: [{ id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, GEN, {})] }],
          assets: spriteState.assets,
        })
        const started = await start()
        expect(warnings()).toEqual([])
        const replaced = new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('no replace-model of the storage of the product'))
          }, 2000)
          const watcher = started.hub.attach({ id: 'watcher', kind: 'output' })
          watcher.subscribe((event) => {
            if (event.type === 'applied' && event.input.source === PRODUCT_FILES_ID) {
              clearTimeout(timer)
              watcher.close()
              resolve()
            }
          })
        })
        const text = JSON.stringify({
          entities: [
            { id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, GEN, { [TARGET]: workbenchComponent })] },
          ],
          assets: spriteState.assets,
        })
        await replaceFile(productFile(), text)
        await replaced
        // One yield: the storage prints its warnings in the continuation of the `submit` await.
        await new Promise((resolve) => setImmediate(resolve))
        expect(warnings()).toEqual([
          `wishem: warning in ${productFile()}:1:${String(text.indexOf(`"${workbenchComponent}"`) + 1)}: Entity ${PRODUCT_E} has the field "target" of "Generator", which refers to the component "${workbenchComponent}", and no component has that ID`,
        ])
      })
    })

    describe('A hand edit of the workbench folder', () => {
      const PLAIN = 'ct_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
      const PLAIN_FIELD = 'fld_1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e'
      const PLAIN_ASSET = 'a_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
      const PLAIN_COMPONENT = 'c_3d4e5f6a-7b8c-4d9e-8f1a-2b3c4d5e6f7a'
      const plainType = { id: PLAIN, label: 'Plain', fields: [{ id: PLAIN_FIELD, label: 'name', type: 'string' }] }
      const withPlain = {
        entities: [],
        assets: [
          ...spriteState.assets,
          {
            id: PLAIN_ASSET,
            enabled: true,
            components: [{ id: PLAIN_COMPONENT, type: PLAIN, enabled: true, fields: {} }],
          },
        ],
      }

      /**
       * Resolves at the next `replace-model` of the storage of the workbench.
       */
      const nextReplace = (target: Construct) =>
        new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('no replace-model of the storage'))
          }, 2000)
          const watcher = target.hub.attach({ id: 'watcher', kind: 'output' })
          watcher.subscribe((event) => {
            if (event.type === 'applied' && event.input.source === FILES_ID) {
              clearTimeout(timer)
              watcher.close()
              resolve()
            }
          })
        })

      it('accepts the new model and prints one warning that names state.json, the field, and the item', async () => {
        await writeModel(folder, [generator], generatorState(E, SPRITE_COMPONENT))
        await writeModel(productFolder, [spriteType, plainType], withPlain)
        const started = await start()
        expect(warnings()).toEqual([])
        const replaced = nextReplace(started)
        await replaceFile(path.join(folder, 'state.json'), JSON.stringify(generatorState(E, PLAIN_COMPONENT)))
        await replaced
        // One yield: the storage prints its warnings in the continuation of the `submit` await.
        await new Promise((resolve) => setImmediate(resolve))
        const stored = part(started, 'store').entities[0]?.components[0]?.fields[TARGET]
        expect(stored).toBe(PLAIN_COMPONENT)
        expect(warnings()).toHaveLength(1)
        expect(warnings()[0]).toContain('wishem: warning in state.json:')
        expect(warnings()[0]).toContain('field "target"')
        expect(warnings()[0]).toContain('has no field "image" of the type "bytes"')
      })

      it('finds a component that a hand edit of the product folder added after the start', async () => {
        const SECOND_ASSET = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e'
        const SECOND_COMPONENT = 'c_7b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5f'
        await writeModel(folder, [generator], generatorState(E, SPRITE_COMPONENT))
        await writeModel(productFolder, [spriteType], spriteState)
        const started = await start()
        const productReplaced = new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('no replace-model of the storage of the product'))
          }, 2000)
          const watcher = started.hub.attach({ id: 'watcher', kind: 'output' })
          watcher.subscribe((event) => {
            if (event.type === 'applied' && event.input.source === PRODUCT_FILES_ID) {
              clearTimeout(timer)
              watcher.close()
              resolve()
            }
          })
        })
        await replaceFile(
          productFile(),
          JSON.stringify({
            entities: [],
            assets: [
              ...spriteState.assets,
              {
                id: SECOND_ASSET,
                enabled: true,
                components: [{ id: SECOND_COMPONENT, type: SPRITE, enabled: true, fields: {} }],
              },
            ],
          }),
        )
        await productReplaced
        const replaced = nextReplace(started)
        await replaceFile(path.join(folder, 'state.json'), JSON.stringify(generatorState(E, SECOND_COMPONENT)))
        await replaced
        // One yield: the storage prints its warnings in the continuation of the `submit` await.
        await new Promise((resolve) => setImmediate(resolve))
        expect(part(started, 'store').entities[0]?.components[0]?.fields[TARGET]).toBe(SECOND_COMPONENT)
        expect(warnings()).toEqual([])
      })
    })
  })

  describe('A warning of a definition file of the product', () => {
    const DUPLICATE = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    const duplicateLabel = { ...counterDefinition('Counter'), id: DUPLICATE, fields: [] }
    const warnings = () => lines.filter((line) => line.includes('warning'))

    it('names the absolute path of the later product file when the warning is found at the start', async () => {
      await writeModel(
        productFolder,
        [colorDefinition, counterDefinition('Counter'), duplicateLabel],
        productState('0'),
      )
      await start()
      expect(warnings()).toHaveLength(1)
      expect(
        warnings()[0]?.startsWith(
          `wishem: warning in ${path.join(productFolder, 'definitions', `${DUPLICATE}.json`)}:`,
        ),
      ).toBe(true)
      expect(lines.some((line) => line.startsWith('wishem: product: warning'))).toBe(false)
    })

    it('names the absolute path of the later product file when a change of the files causes the warning', async () => {
      await start()
      const file = path.join(productFolder, 'definitions', 'dup.json')
      await writeFile(file, JSON.stringify(duplicateLabel))
      await eventually(() => warnings().length === 1)
      expect(warnings()[0]?.startsWith(`wishem: warning in ${file}:`)).toBe(true)
      expect(lines.some((line) => line.startsWith('wishem: product: warning'))).toBe(false)
    })

    it('names the relative path for a warning of the workbench folder', async () => {
      await writeFile(
        path.join(folder, 'definitions', 'dup.json'),
        JSON.stringify({ ...definition, id: DUPLICATE, fields: [] }),
      )
      await start()
      expect(warnings()).toHaveLength(1)
      expect(warnings()[0]?.startsWith('wishem: warning in definitions/dup.json:')).toBe(true)
    })
  })

  describe('A mounted product is a second store', () => {
    it('holds the workbench in the part store and the product in the part product', async () => {
      const started = await start()
      expect(part(started, 'store').definitions.map(({ label }) => label)).toEqual(['AppBar'])
      expect(
        part(started, 'product')
          .definitions.map(({ label }) => label)
          .sort(),
      ).toEqual(['Color', 'Counter'])
      expect(part(started, 'product').entities).toHaveLength(1)
    })

    it('exports the default port 4747', () => {
      expect(DEFAULT_PORT).toBe(4747)
    })

    it('exports the IDs of the product', () => {
      expect([PRODUCT_ID, PRODUCT_FILES_ID, PRODUCT_FILES_WRITER_ID]).toEqual([
        'product',
        'product-files',
        'product-files-writer',
      ])
    })

    it('changes the part product and not the part store for an input to the product', async () => {
      const started = await start()
      const before = part(started, 'store')
      expect((await setCount(client(started), '7')).ok).toBe(true)
      expect(count(started)).toBe('7')
      expect(part(started, 'store')).toBe(before)
    })

    it('changes the part store and not the part product for an input to the workbench', async () => {
      const started = await start()
      const before = part(started, 'product')
      expect(before.entities).toHaveLength(1)
      expect((await setTitle(client(started), 'Second')).ok).toBe(true)
      expect(part(started, 'product')).toBe(before)
    })

    it('has no part product and refuses a product input when no product is mounted', async () => {
      const started = await start({ product: undefined })
      expect(Object.keys(started.hub.read())).not.toContain('product')
      const outcome = await setCount(client(started), '7')
      expect(outcome).toMatchObject({ ok: false, reason: 'unknown-type' })
    })

    it('refuses a product entity with a component of the workbench', async () => {
      const started = await start()
      const before = part(started, 'product')
      const port = client(started)
      const id = 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6'
      const outcome = await port.submit(
        storeInputs('product').addEntity({ id, components: [comp(id, CT, { [FLD]: 'x' })] }),
      )
      expect(outcome).toMatchObject({ ok: false, reason: 'invalid' })
      expect(part(started, 'product')).toBe(before)
      const control = await port.submit(
        storeInputs('product').addEntity({ id, components: [comp(id, COUNTER_CT, { [COUNT_FLD]: '1' })] }),
      )
      expect(control.ok).toBe(true)
    })
  })

  describe('wrapProduct and onStorageIdle', () => {
    /**
     * Counts the inputs that the wrapped store applies.
     */
    const counting = () => {
      const seen: string[] = []
      const wrap = (store: ModelSubsystem<Model>): ModelSubsystem<Model> => ({
        ...store,
        apply: (current, input, context) => {
          seen.push(input.type)
          return store.apply(current, input, context)
        },
      })
      return { seen, wrap }
    }

    it('gives the hub the wrapped store in place of the store product, after the store and its byte index', async () => {
      const { seen, wrap } = counting()
      const started = await start({ wrapProduct: wrap })
      expect(Object.keys(started.hub.read())).toEqual([
        'bytes',
        'store',
        'asset-files',
        'product-bytes',
        'product',
        'product-asset-files',
      ])
      expect((await setCount(client(started), '7')).ok).toBe(true)
      expect(seen).toEqual(['product/set-field'])
      expect(count(started)).toBe('7')
    })

    it('writes the state.json of the product for a change of the part product', async () => {
      const { wrap } = counting()
      const started = await start({ wrapProduct: wrap })
      await setCount(client(started), '7')
      await eventually(() => fileHas(productFolder, '"7"'))
    })

    it('does not call wrapProduct with no product', async () => {
      const wrap = vi.fn((store: ModelSubsystem<Model>) => store)
      const started = await start({ product: undefined, wrapProduct: wrap })
      expect(wrap).not.toHaveBeenCalled()
      expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files'])
    })

    it('rejects a result with the ID store, and opens no server', async () => {
      vi.mocked(serveHub).mockClear()
      await expect(start({ wrapProduct: (store) => ({ ...store, id: 'store' }) })).rejects.toThrow('product')
      expect(serveHub).not.toHaveBeenCalled()
    })

    it('rejects a result with an ID that is not product, and names both IDs', async () => {
      vi.mocked(serveHub).mockClear()
      await expect(start({ wrapProduct: (store) => ({ ...store, id: 'wrapped' }) })).rejects.toThrow(
        'wrapProduct must give a subsystem with the ID "product", but it gave the ID "wrapped"',
      )
      expect(serveHub).not.toHaveBeenCalled()
    })

    it('calls onStorageIdle with product after the write of the product state.json', async () => {
      const idle: { store: string; written: boolean }[] = []
      const started = await start({
        onStorageIdle: (store) => {
          idle.push({ store, written: readFileSync(productFile(), 'utf8').includes('"7"') })
        },
      })
      await setCount(client(started), '7')
      await eventually(() => idle.some(({ store, written }) => store === 'product' && written))
    })

    it('calls onStorageIdle with store after the write of the workbench state.json', async () => {
      const idle: { store: string; written: boolean }[] = []
      const started = await start({
        onStorageIdle: (store) => {
          idle.push({ store, written: readFileSync(path.join(folder, 'state.json'), 'utf8').includes('Second') })
        },
      })
      await setTitle(client(started), 'Second')
      await eventually(() => idle.some(({ store, written }) => store === 'store' && written))
    })
  })

  describe('Each model has its own model folder', () => {
    it('follows a hand edit of the product with one product/replace-model input', async () => {
      const started = await start()
      const before = part(started, 'store')
      await writeFile(productFile(), JSON.stringify(productState('5')))
      await eventually(() => count(started) === '5')
      await settled(WORKBENCH(), PRODUCT())
      expect(started.hub.record().map(({ type, source }) => [type, source])).toEqual([
        ['product/replace-model', PRODUCT_FILES_ID],
      ])
      expect(part(started, 'store')).toBe(before)
    })

    it('writes the product input to the product folder only', async () => {
      const started = await start()
      await setCount(client(started), '7')
      await eventually(() => fileHas(productFolder, '"7"'))
      await settled(WORKBENCH(), PRODUCT())
      expect(JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8'))).toEqual(state('Wishem'))
    })

    it('writes the workbench input to the model folder only', async () => {
      const started = await start()
      await setTitle(client(started), 'Second')
      await eventually(() => fileHas(folder, 'Second'))
      await settled(WORKBENCH(), PRODUCT())
      expect(JSON.parse(await readFile(productFile(), 'utf8'))).toEqual(productState('0'))
    })

    it('gives the failure of the product watch to onWatchError', async () => {
      const onWatchError = vi.fn()
      await start({ onWatchError })
      const index = vi.mocked(watch).mock.calls.findIndex(([target]) => String(target).startsWith(productFolder))
      const watcher = vi.mocked(watch).mock.results[index]?.value as FSWatcher
      const failure = new Error('product watch failed')
      watcher.emit('error', failure)
      expect(onWatchError).toHaveBeenCalledWith(failure)
    })

    it('keeps the count of the product after a stop and a start', async () => {
      const first = await start()
      await setCount(client(first), '9')
      await first.close()
      const again = await start()
      expect(count(again)).toBe('9')
    })

    it('restores the product with a rewind and writes its file', async () => {
      const started = await start()
      const port = client(started)
      const before = started.hub.record().at(-1)?.seq ?? 0
      await setCount(port, '3')
      await eventually(() => fileHas(productFolder, '"3"'))
      expect((await port.submit(hubInputs.rewind(before))).ok).toBe(true)
      await eventually(() => fileHas(productFolder, '"0"'))
      expect(count(started)).toBe('0')
      expect(JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8'))).toEqual(state('Wishem'))
    })

    it('restores the two models with one rewind and writes the two files', async () => {
      const started = await start()
      const port = client(started)
      const before = started.hub.record().at(-1)?.seq ?? 0
      await setTitle(port, 'Second')
      await setCount(port, '3')
      await eventually(async () => (await fileHas(folder, 'Second')) && (await fileHas(productFolder, '"3"')))
      expect((await port.submit(hubInputs.rewind(before))).ok).toBe(true)
      await eventually(async () => (await fileHas(folder, 'Wishem')) && (await fileHas(productFolder, '"0"')))
    })

    it('rejects with an Error for the same folder, before it reads a folder', async () => {
      const missing = path.join(folder, 'missing')
      const error: unknown = await start({ folder: missing, product: missing }).catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(Error)
      expect(error).not.toBeInstanceOf(ModelError)
      expect((error as Error).message).toBe('the product folder and the model folder are the same folder')
      expect(vi.mocked(readModelFolder)).not.toHaveBeenCalled()
      expect(vi.mocked(createHub)).not.toHaveBeenCalled()
    })

    it('rejects for the same folder that is given in two spellings', async () => {
      const spelled = `${folder}/../${path.basename(folder)}`
      await expect(start({ product: spelled })).rejects.toThrow('are the same folder')
    })

    it('starts with a product folder inside the model folder and sends no product input for a hand edit of the model', async () => {
      const nested = path.join(folder, 'product')
      await writeModel(nested, [colorDefinition, counterDefinition('Counter')], productState('0'))
      const started = await start({ product: nested })
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('By hand')))
      await eventually(() => workbenchTitle(started) === 'By hand')
      await settled(WORKBENCH(), { folder: nested, store: 'product' })
      expect(started.hub.record().map(({ type }) => type)).toEqual(['store/replace-model'])
      await writeFile(path.join(nested, 'state.json'), JSON.stringify(productState('4')))
      await eventually(() => count(started) === '4')
      await settled(WORKBENCH(), { folder: nested, store: 'product' })
      expect(started.hub.record().map(({ type }) => type)).toEqual(['store/replace-model', 'product/replace-model'])
    })
  })

  describe('A product that is not correct at the start', () => {
    it('rejects with a ModelError whose problem names the absolute path of the file', async () => {
      await writeFile(productFile(), '{ nope')
      const error: unknown = await start().catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(ModelError)
      expect((error as ModelError).problems.map(({ source }) => source)).toEqual([productFile()])
      expect(vi.mocked(createHub)).not.toHaveBeenCalled()
      expect(vi.mocked(watch)).not.toHaveBeenCalled()
    })

    it('rejects with a problem of the product that uses a component type of the workbench', async () => {
      await writeFile(
        productFile(),
        JSON.stringify({
          entities: [{ id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, CT, { [FLD]: 'x' })] }],
        }),
      )
      const error: unknown = await start().catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(ModelError)
      const sources = (error as ModelError).problems.map(({ source }) => source)
      expect(sources.length).toBeGreaterThan(0)
      expect(sources.every((source) => source === productFile())).toBe(true)
    })

    it('rejects with the problems of the two folders, the product with the absolute path', async () => {
      await writeFile(path.join(folder, 'state.json'), '{')
      await writeFile(productFile(), '{')
      const error: unknown = await start().catch((caught: unknown) => caught)
      expect((error as ModelError).problems.map(({ source }) => source)).toEqual(['state.json', productFile()])
    })

    it('rejects with a problem that names a product folder that does not exist', async () => {
      const missing = path.join(productFolder, 'missing')
      const error: unknown = await start({ product: missing }).catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(ModelError)
      expect((error as ModelError).problems[0]?.source).toBe(missing)
    })

    it('names the absolute path for a product folder that is given as a relative path', async () => {
      await writeFile(productFile(), '{')
      const error: unknown = await start({ product: path.relative(process.cwd(), productFolder) }).catch(
        (caught: unknown) => caught,
      )
      expect((error as ModelError).problems[0]?.source).toBe(productFile())
    })

    it('names the absolute path for a relative product folder that does not exist', async () => {
      const missing = path.join('wishem-no-such-product', 'model')
      const error: unknown = await start({ product: missing }).catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(ModelError)
      expect((error as ModelError).problems[0]?.source).toBe(path.resolve(missing))
    })
  })

  describe('The construct closes each part', () => {
    it('closes the storage subsystem of the model folder when the product storage cannot attach', async () => {
      const closed: string[] = []
      vi.mocked(createHub).mockImplementationOnce((options) => {
        const hub = actualCreateHub(options)
        const attach = hub.attach.bind(hub)
        hub.attach = (request: Parameters<Hub['attach']>[0]) => {
          if (request.id === PRODUCT_FILES_WRITER_ID) {
            throw new Error('no product writer')
          }
          const port = attach(request)
          const close = port.close.bind(port)
          port.close = () => {
            closed.push(request.id)
            close()
          }
          return port
        }
        return hub
      })
      await expect(start()).rejects.toThrow('no product writer')
      expect([...closed].sort()).toEqual([FILES_ID, 'files-writer', 'store-picture-history', PRODUCT_FILES_ID].sort())
    })

    it('gives one promise for close() called two times and closes each port of the two storage subsystems one time', async () => {
      const closed = trackClosedPorts()
      const started = await start()
      const one = started.close()
      expect(started.close()).toBe(one)
      await one
      await started.close()
      expect([...closed].sort()).toEqual(STORAGE_IDS)
    })

    it('waits for a read of the product folder', async () => {
      const started = await start()
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      vi.mocked(readModelFolder).mockImplementation(async (target) => {
        const result = await actualReadModelFolder(target)
        if (target === productFolder) {
          await gate
        }
        return result
      })
      vi.mocked(readModelFolder).mockClear()
      await writeFile(productFile(), JSON.stringify(productState('6')))
      await eventually(() => vi.mocked(readModelFolder).mock.calls.some(([target]) => target === productFolder))
      let closed = false
      const closing = started.close().then(() => {
        closed = true
      })
      await pause(200)
      expect(closed).toBe(false)
      release()
      await closing
      expect(closed).toBe(true)
    })

    it('closes the two storage subsystems and leaves no watcher for a port in use', async () => {
      const closed = trackClosedPorts()
      const blocker = createServer()
      await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
      const { port } = blocker.address() as AddressInfo
      try {
        await expect(start({ port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
        expect(vi.mocked(watch)).not.toHaveBeenCalled()
        expect([...closed].sort()).toEqual(STORAGE_IDS)
      } finally {
        await new Promise<void>((resolve) =>
          blocker.close(() => {
            resolve()
          }),
        )
      }
    })

    it('stops the hub and closes each part when the watch of the product folder cannot start', async () => {
      const port = await freePort()
      const opened: FSWatcher[] = []
      vi.mocked(watch).mockImplementation((target: PathLike, ...rest: unknown[]) => {
        if (String(target).startsWith(productFolder)) {
          throw new Error('no product watch')
        }
        const watcher = (actualWatch as (...args: unknown[]) => FSWatcher)(target, ...rest)
        vi.spyOn(watcher, 'close')
        opened.push(watcher)
        return watcher
      })
      const closed = trackClosedPorts()
      await expect(start({ port })).rejects.toThrow('no product watch')
      const hub = vi.mocked(createHub).mock.results[0]?.value as Hub
      expect(hub.status).toBe('stopped')
      expect(opened.length).toBeGreaterThan(0)
      opened.forEach((watcher) => {
        expect(watcher.close).toHaveBeenCalled()
      })
      expect(await canListen(port)).toBe(true)
      expect([...closed].sort()).toEqual(STORAGE_IDS)
    })
  })

  describe('The lines about the product start with wishem: product: ', () => {
    const isProblem = (line: string) => line.startsWith('wishem: problem in ')

    it('prints the last correct model and the correct model again for the product', async () => {
      await start()
      await writeFile(productFile(), '{')
      await eventually(() => lines.includes('wishem: product: the last correct model stays'))
      expect(lines.filter(isProblem)).toEqual([`wishem: problem in ${productFile()}:1:2: the text is not valid JSON`])
      expect(lines).not.toContain('wishem: the last correct model stays')
      await writeFile(productFile(), JSON.stringify(productState('2')))
      await eventually(() => lines.some((line) => line.startsWith('wishem: product: the model is correct: ')))
      expect(lines.filter((line) => line.startsWith('wishem: the model is correct'))).toEqual([])
    })

    it('keeps the lines of the workbench model as they are', async () => {
      await start()
      await writeFile(path.join(folder, 'state.json'), '{')
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      expect(lines.filter(isProblem)).toEqual(['wishem: problem in state.json:1:2: the text is not valid JSON'])
      expect(lines.filter((line) => line.startsWith('wishem: product: '))).toEqual([])
    })

    it.skipIf(rootCannotLock)(
      'prints the hold of the product with the prefix and not the hold of the workbench',
      async () => {
        await lockProductDefinitions()
        const started = await start()
        expect((await relabelProduct(started, client(started))).ok).toBe(true)
        await eventually(() => lines.some((line) => line.includes('state.json is not written')))
        const held = lines.filter((line) => line.includes('state.json is not written'))
        expect(held).toHaveLength(1)
        expect(held[0]?.startsWith('wishem: product: ')).toBe(true)
      },
    )

    it.skipIf(rootCannotLock)(
      'prints the stop with a hold of the product with the prefix, and one line only',
      async () => {
        await lockProductDefinitions()
        const started = await start()
        await relabelProduct(started, client(started))
        await started.close()
        const lost = lines.filter((line) => line.includes('does not hold the last changes of the store'))
        expect(lost).toHaveLength(1)
        expect(lost[0]?.startsWith('wishem: product: ')).toBe(true)
      },
    )

    it('names the absolute path of a failed product write', async () => {
      const started = await start()
      await rm(productFolder, { recursive: true, force: true })
      await setCount(client(started), '8')
      await eventually(() => lines.some((line) => line.includes('cannot write')))
      const failed = lines.filter((line) => line.includes('cannot write'))
      expect(failed[0]?.startsWith(`wishem: product: cannot write ${productFile()}: `)).toBe(true)
    })
  })
})

describe('startConstruct with the hooks wrapStore and onStart', () => {
  let folder: string
  let construct: Construct | undefined
  let sockets: WebSocket[]
  let links: RemoteLink[]
  const inputs = storeInputs()
  const gates: (() => void)[] = []

  const extra: ModelSubsystem<{ n: number }> = {
    id: 'extra',
    inputs: ['extra/add'],
    initial: { n: 0 },
    apply: (part) => ({ n: part.n + 1 }),
  }

  const marker: ModelSubsystem<number> = { id: 'marker', inputs: ['marker/bump'], initial: 0, apply: (part) => part }

  /**
   * A promise that the test settles by hand.
   */
  const hold = () => {
    let release: () => void = () => undefined
    const promise = new Promise<void>((resolve) => {
      release = resolve
    })
    gates.push(release)
    return { promise, release }
  }

  const start = async (options: Partial<ConstructOptions> = {}) => {
    construct = await startConstruct({ folder, port: 0, log: () => undefined, ...options })
    return construct
  }

  const connectLink = async (url: string, id: string) => {
    const socket = new WebSocket(url)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'input' }])
    links.push(link)
    return link
  }

  /**
   * The first WebSocket error of a connection to the url.
   */
  const refusal = (url: string) =>
    new Promise<Error>((resolve, reject) => {
      const socket = new WebSocket(url)
      sockets.push(socket)
      socket.once('error', resolve)
      socket.once('open', () => {
        reject(new Error('the link accepted the connection'))
      })
    })

  const setTitle = (value: string) => inputs.setField({ component: cid(E, CT), field: FLD, value })

  beforeEach(async () => {
    sockets = []
    links = []
    construct = undefined
    vi.mocked(createHub).mockClear()
    vi.mocked(serveHub).mockClear()
    vi.mocked(watch).mockReset()
    vi.mocked(watch).mockImplementation(actualWatch)
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-construct-'))
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Wishem')))
  })

  afterEach(async () => {
    gates.splice(0).forEach((release) => {
      release()
    })
    links.forEach((link) => {
      link.close()
    })
    sockets.forEach((socket) => {
      socket.terminate()
    })
    await construct?.close()
    await rm(folder, { recursive: true, force: true })
  })

  describe('wrapStore', () => {
    it('gives the hub the subsystems of the list in place of the store', async () => {
      const started = await start({ wrapStore: (store) => [marker, store], subsystems: [extra] })
      expect(Object.keys(started.hub.read())).toEqual(['bytes', 'marker', 'store', 'asset-files', 'extra'])
    })

    it('writes the part store with the storage subsystem', async () => {
      const started = await start({ wrapStore: (store) => [marker, store] })
      const port = started.hub.attach({ id: 'client', kind: 'input' })
      expect((await port.submit(setTitle('Written'))).ok).toBe(true)
      await eventually(async () => {
        const written = JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8')) as ReturnType<typeof state>
        return written.entities[0].components[0].fields[FLD] === 'Written'
      })
    })

    it('gives the byte index and the store first, and serves the link before the hub starts, with no option', async () => {
      let statusAtServe: string | undefined
      const actual = await vi.importActual<typeof import('./serve-hub.js')>('./serve-hub.js')
      vi.mocked(serveHub).mockImplementationOnce((hub, serveOptions) => {
        statusAtServe = hub.status
        return actual.serveHub(hub, serveOptions)
      })
      const started = await start({ subsystems: [extra] })
      expect(Object.keys(started.hub.read())).toEqual(['bytes', 'store', 'asset-files', 'extra'])
      expect(statusAtServe).toBe('created')
    })
  })

  describe('onStart', () => {
    it('puts the input of onStart before the input of a client', async () => {
      const port = await freePort()
      let statusInOnStart: string | undefined
      let release: () => void = () => undefined
      const bootSubmitted = new Promise<void>((resolve) => {
        release = resolve
      })
      const starting = startConstruct({
        folder,
        port,
        log: () => undefined,
        subsystems: [extra],
        onStart: async (hub) => {
          statusInOnStart = hub.status
          await hub.attach({ id: 'boot', kind: 'input' }).submit({ type: 'extra/add' })
          release()
        },
      })
      await bootSubmitted
      const url = `ws://127.0.0.1:${port}/link`
      const link = await vi.waitFor(() => connectLink(url, 'page-a'), { timeout: 5_000, interval: 10 })
      const outcome = await link.ports['page-a'].submit(setTitle('Client'))
      expect(outcome.ok).toBe(true)
      construct = await starting
      expect(statusInOnStart).toBe('running')
      expect(construct.hub.record().map(({ type }) => type)).toEqual(['extra/add', 'store/set-field'])
    })

    it('starts no watch of the model folder while onStart runs', async () => {
      let watchesInOnStart = -1
      await start({
        onStart: () => {
          watchesInOnStart = vi.mocked(watch).mock.calls.length
        },
      })
      expect(watchesInOnStart).toBe(0)
      expect(vi.mocked(watch)).toHaveBeenCalled()
    })

    it('refuses a connection while onStart runs, and serves after it ends', async () => {
      const port = await freePort()
      const gate = hold()
      const entered = hold()
      const starting = startConstruct({
        folder,
        port,
        log: () => undefined,
        onStart: async () => {
          entered.release()
          await gate.promise
        },
      })
      await entered.promise
      const error = await refusal(`ws://127.0.0.1:${port}/link`)
      expect(error).toMatchObject({ code: 'ECONNREFUSED' })
      gate.release()
      construct = await starting
      const link = await connectLink(construct.linkUrl, 'page-a')
      expect((link.ports['page-a'].read().store as Model).entities).toHaveLength(1)
    })

    it('puts the input of onStart before the replace-model of a hand edit saved while onStart runs', async () => {
      const gate = hold()
      const entered = hold()
      const idle = hold()
      const actual = await vi.importActual<typeof import('./model-folder-storage.js')>('./model-folder-storage.js')
      vi.mocked(attachModelFolderStorage).mockImplementationOnce((storageOptions) =>
        actual.attachModelFolderStorage({
          ...storageOptions,
          onIdle: () => {
            const entity = (storageOptions.hub.read().store as Model).entities[0]
            if (entity.components[0].fields[FLD] === 'By hand') {
              idle.release()
            }
          },
        }),
      )
      const starting = start({
        subsystems: [extra],
        onStart: async (hub) => {
          await hub.attach({ id: 'boot', kind: 'input' }).submit({ type: 'extra/add' })
          entered.release()
          await gate.promise
        },
      })
      await entered.promise
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('By hand')))
      gate.release()
      const started = await starting
      await idle.promise
      const entity = (started.hub.read().store as Model).entities[0]
      expect(entity.components[0].fields[FLD]).toBe('By hand')
      expect(started.hub.record().map(({ type }) => type)).toEqual(['extra/add', 'store/replace-model'])
    })
  })

  describe('A failed onStart stops the start', () => {
    it('rejects with the error of onStart, stops the hub, frees the port, and starts no watch', async () => {
      const port = await freePort()
      const failure = new Error('onStart failed')
      await expect(
        startConstruct({ folder, port, log: () => undefined, onStart: () => Promise.reject(failure) }),
      ).rejects.toBe(failure)
      const hub = vi.mocked(createHub).mock.results[0]?.value as Hub
      expect(hub.status).toBe('stopped')
      expect(vi.mocked(watch)).not.toHaveBeenCalled()
      expect(vi.mocked(serveHub)).not.toHaveBeenCalled()
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('After')))
      expect(hub.record()).toEqual([])
      construct = await startConstruct({ folder, port, log: () => undefined })
      expect(construct.linkUrl).toBe(`ws://127.0.0.1:${port}/link`)
    })

    it('rejects with the error of onStart when onStart stops the hub before it fails', async () => {
      const failure = new Error('onStart failed')
      await expect(
        startConstruct({
          folder,
          port: 0,
          log: () => undefined,
          onStart: (hub) => {
            hub.stop()
            throw failure
          },
        }),
      ).rejects.toBe(failure)
    })

    it('closes the storage subsystem of the model folder when onStart fails', async () => {
      const actual = await vi.importActual<typeof import('./model-folder-storage.js')>('./model-folder-storage.js')
      const closes: ReturnType<typeof vi.fn>[] = []
      vi.mocked(attachModelFolderStorage).mockImplementationOnce((storageOptions) => {
        const storage = actual.attachModelFolderStorage(storageOptions)
        const close = vi.fn(() => storage.close())
        closes.push(close)
        return { ...storage, close }
      })
      await expect(
        startConstruct({
          folder,
          port: 0,
          log: () => undefined,
          onStart: () => Promise.reject(new Error('onStart failed')),
        }),
      ).rejects.toThrow('onStart failed')
      expect(closes).toHaveLength(1)
      expect(closes[0]).toHaveBeenCalledTimes(1)
    })

    it('rejects with the error of the link when the port is in use after onStart, and stops the hub', async () => {
      const blocker = createServer()
      await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
      const { port } = blocker.address() as AddressInfo
      try {
        let ran = false
        await expect(
          startConstruct({
            folder,
            port,
            log: () => undefined,
            onStart: () => {
              ran = true
            },
          }),
        ).rejects.toMatchObject({ code: 'EADDRINUSE' })
        expect(ran).toBe(true)
        const hub = vi.mocked(createHub).mock.results[0]?.value as Hub
        expect(hub.status).toBe('stopped')
        expect(vi.mocked(watch)).not.toHaveBeenCalled()
      } finally {
        await new Promise<void>((resolve) =>
          blocker.close(() => {
            resolve()
          }),
        )
      }
      construct = await startConstruct({ folder, port, log: () => undefined })
      expect(construct.linkUrl).toBe(`ws://127.0.0.1:${port}/link`)
    })
  })
})
