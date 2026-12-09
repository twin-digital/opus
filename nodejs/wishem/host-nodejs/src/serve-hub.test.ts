import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createTime } from '@thrashplay/wishem-clock'
import { createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, LINK_PROTOCOL_VERSION, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, ModelSubsystem, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { serveHub } from './serve-hub.js'
import type { HubServer, ServeHubOptions } from './serve-hub.js'

const model: Model = { assets: [], definitions: [], entities: [] }

const makeHub = () => createHub({ subsystems: [createTime(), createStore({ model })] })

const eventually = async (check: () => boolean, ms = 2000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 20 },
  )
}

const within = async <T>(promise: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${what} did not end in ${String(ms)} ms`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The limit of one wait on a socket, a request, or a server.
 */
const LIMIT_MS = 5000

const portOf = (server: HubServer) => Number(new URL(server.url).port)

const canListen = (port: number) =>
  within(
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
    }),
    LIMIT_MS,
    'the probe of the port',
  )

describe('serveHub', () => {
  let servers: HubServer[]
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let blockers: ReturnType<typeof createServer>[]

  const serve = async (hub: Hub, port = 0, handleRequest?: ServeHubOptions['handleRequest']) => {
    const listening = serveHub(hub, { port, ...(handleRequest === undefined ? {} : { handleRequest }) })
    const server = await within(listening, LIMIT_MS, 'the start of the server')
    servers.push(server)
    return server
  }

  const open = async (server: HubServer, id = 'viewer') => {
    const socket = new WebSocket(server.linkUrl)
    sockets.push(socket)
    const opened = webSocketChannel(socket).then((channel) => openLink(channel, [{ id, kind: 'output' }]))
    const link = await within(opened, LIMIT_MS, 'the open of a link')
    links.push(link)
    return link
  }

  /**
   * Gives the `welcome` message that the hub sends for a hello.
   */
  const welcomeOf = async (server: HubServer) => {
    const socket = new WebSocket(server.linkUrl)
    sockets.push(socket)
    const channel = await within(webSocketChannel(socket), LIMIT_MS, 'the open of a socket')
    const text = new Promise<string>((resolve) => {
      channel.onMessage(resolve)
    })
    channel.send(
      JSON.stringify({ t: 'hello', protocol: LINK_PROTOCOL_VERSION, subsystems: [{ id: 'probe', kind: 'output' }] }),
    )
    return JSON.parse(await within(text, LIMIT_MS, 'the welcome')) as { t: string; status: string }
  }

  afterEach(async () => {
    links.forEach((link) => {
      link.close()
    })
    sockets.forEach((socket) => {
      socket.close()
    })
    const closed = Promise.all(servers.map((server) => server.close()))
    await within(closed, LIMIT_MS, 'the close of each server')
    const released = Promise.all(
      blockers.map(
        (blocker) =>
          new Promise<void>((resolve) =>
            blocker.close(() => {
              resolve()
            }),
          ),
      ),
    )
    await within(released, LIMIT_MS, 'the close of each blocker')
  })

  const setup = () => {
    servers = []
    sockets = []
    links = []
    blockers = []
  }

  describe('close with keepHub', () => {
    it('sends stopping to each client, closes each client, frees the port, and keeps the hub running', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      hub.start()
      const port = portOf(server)
      const events: HubEvent['type'][][] = []
      const opened: RemoteLink[] = []
      for (let index = 0; index < 2; index++) {
        const link = await open(server, `viewer-${String(index)}`)
        opened.push(link)
        const seen: HubEvent['type'][] = []
        events.push(seen)
        link.ports[`viewer-${String(index)}`].subscribe((event) => seen.push(event.type))
      }

      await within(server.close({ keepHub: true }), 5000, 'the close')
      await within(Promise.all(opened.map((link) => link.closed)), 5000, 'the close of each link')

      expect(events).toEqual([['stopping'], ['stopping']])
      expect(hub.status).toBe('running')
      expect(await canListen(port)).toBe(true)
    })

    it('lets a new server serve the same hub on the same port', async () => {
      setup()
      const hub = makeHub()
      const first = await serve(hub)
      hub.start()
      await open(first)
      await within(first.close({ keepHub: true }), 5000, 'the close')

      const second = await serve(hub, portOf(first))
      const link = await open(second)

      expect(second.linkUrl).toBe(first.linkUrl)
      expect(link.ports.viewer.read()).toEqual(hub.read())
    })
  })

  describe('with a server', () => {
    it('names 127.0.0.1 and the selected port, and sends welcome with the parts time and store', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      hub.start()
      const port = portOf(server)
      expect(port).toBeGreaterThan(0)
      expect(server.url).toBe(`http://127.0.0.1:${port}`)
      expect(server.linkUrl).toBe(`ws://127.0.0.1:${port}/link`)
      const link = await open(server)
      expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'time'])
    })

    it('does not start the hub', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      expect(hub.status).toBe('created')
      expect((await welcomeOf(server)).status).toBe('created')
      const link = await open(server)
      const events: HubEvent[] = []
      link.ports.viewer.subscribe((event) => {
        events.push(event)
      })
      hub.start()
      await eventually(() => events.some((event) => event.type === 'started'))
    })

    it('refuses a foreign Origin with 403', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      hub.start()
      const { WebSocket: NodeSocket } = await import('ws')
      const socket = new NodeSocket(server.linkUrl, { headers: { Origin: 'https://example.com' } })
      const refused = new Promise<number>((resolve) => {
        socket.on('unexpected-response', (_request, response) => {
          resolve(response.statusCode ?? 0)
        })
        socket.on('error', () => undefined)
      })
      const status = await within(refused, LIMIT_MS, 'the answer to the upgrade')
      expect(status).toBe(403)
    })

    it('answers a plain request with 404 and a JSON error', async () => {
      setup()
      const server = await serve(makeHub())
      const response = await within(fetch(`${server.url}/x`), LIMIT_MS, 'the response')
      expect(response.status).toBe(404)
      expect(typeof ((await within(response.json(), LIMIT_MS, 'the body')) as { error: unknown }).error).toBe('string')
    })
  })

  describe('with a request handler', () => {
    it('gives GET / to the handler and still serves the link', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub, 0, (_request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/plain' })
        response.end('ok')
      })
      hub.start()
      const response = await within(fetch(`${server.url}/`), LIMIT_MS, 'the response')
      expect(response.status).toBe(200)
      expect(await within(response.text(), LIMIT_MS, 'the body')).toBe('ok')
      expect(Object.keys((await open(server)).ports.viewer.read()).sort()).toEqual(['store', 'time'])
    })

    it('answers a WebSocket at /links with 404 and gives the handler no request', async () => {
      setup()
      const requests: string[] = []
      const hub = makeHub()
      const server = await serve(hub, 0, (request, response) => {
        requests.push(request.url ?? '')
        response.end('ok')
      })
      hub.start()
      const { WebSocket: NodeSocket } = await import('ws')
      const socket = new NodeSocket(`ws://127.0.0.1:${portOf(server)}/links`)
      const refused = new Promise<number>((resolve) => {
        socket.on('unexpected-response', (_request, response) => {
          resolve(response.statusCode ?? 0)
        })
        socket.on('error', () => undefined)
      })
      const status = await within(refused, LIMIT_MS, 'the answer to the upgrade')
      expect(status).toBe(404)
      expect(requests).toEqual([])
      expect(hub.status).toBe('running')
      expect(() => {
        hub.attach({ id: 'viewer', kind: 'output' }).close()
      }).not.toThrow()
    })

    it.each([
      [
        'throws',
        () => {
          throw new Error('boom')
        },
      ],
      ['rejects', () => Promise.reject(new Error('boom'))],
    ])('answers 500 and keeps the link running when the handler %s', async (_label, handler) => {
      setup()
      const hub = makeHub()
      const server = await serve(hub, 0, handler)
      hub.start()
      const response = await within(fetch(`${server.url}/`), LIMIT_MS, 'the response')
      expect(response.status).toBe(500)
      expect(response.headers.get('content-type')).toBe('application/json')
      expect(typeof ((await within(response.json(), LIMIT_MS, 'the body')) as { error: unknown }).error).toBe('string')
      expect((await welcomeOf(server)).status).toBe('running')
      expect(hub.status).toBe('running')
    })

    it('destroys the response when the handler fails after it sent the headers', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub, 0, (_request, response) => {
        response.writeHead(200)
        response.write('part')
        throw new Error('boom')
      })
      hub.start()
      const body = fetch(`${server.url}/`).then((response) => response.text())
      await expect(within(body, LIMIT_MS, 'the body')).rejects.toThrow(/^(?!the body did not end)/)
      expect((await welcomeOf(server)).status).toBe('running')
    })
  })

  describe('with a port in use', () => {
    it('rejects with EADDRINUSE, attaches nothing, and works on port 0 afterwards', async () => {
      setup()
      const blocker = createServer()
      blockers.push(blocker)
      const listening = new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
      await within(listening, LIMIT_MS, 'the listen of the blocker')
      const { port } = blocker.address() as AddressInfo
      const hub = makeHub()
      await expect(within(serveHub(hub, { port }), LIMIT_MS, 'the start of the server')).rejects.toMatchObject({
        code: 'EADDRINUSE',
      })
      expect(hub.status).toBe('created')
      const server = await serve(hub)
      expect(portOf(server)).not.toBe(port)
      hub.start()
      expect(Object.keys((await open(server)).ports.viewer.read()).sort()).toEqual(['store', 'time'])
    })
  })

  describe('close', () => {
    it('stops the hub, ends the link, and releases the port', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      hub.start()
      const link = await open(server)
      const events: HubEvent[] = []
      link.ports.viewer.subscribe((event) => {
        events.push(event)
      })
      const port = portOf(server)
      await within(server.close(), LIMIT_MS, 'the close')
      expect(events.map(({ type }) => type)).toContain('stopping')
      await within(link.closed, LIMIT_MS, 'the close of the link')
      expect(hub.status).toBe('stopped')
      expect(await canListen(port)).toBe(true)
    })

    it('ends with a request in progress that the handler never answers', async () => {
      setup()
      const hub = makeHub()
      let arrived!: () => void
      const requested = new Promise<void>((resolve) => {
        arrived = resolve
      })
      const server = await serve(hub, 0, () => {
        arrived()
      })
      hub.start()
      const pending = fetch(`${server.url}/`).catch(() => undefined)
      await within(requested, 10_000, 'the request')
      await within(server.close(), 10_000, 'the close')
      await within(pending, LIMIT_MS, 'the end of the request')
    }, 20_000)

    it('gives the same promise on two calls', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      hub.start()
      const first = server.close()
      expect(server.close()).toBe(first)
      await within(expect(first).resolves.toBeUndefined(), LIMIT_MS, 'the close')
    })

    it('works when the hub never started, and releases the port', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      const port = portOf(server)
      await within(expect(server.close()).resolves.toBeUndefined(), LIMIT_MS, 'the close')
      expect(hub.status).toBe('created')
      expect(await canListen(port)).toBe(true)
    })

    it('works after the caller stopped the hub', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      hub.start()
      hub.stop()
      await within(expect(server.close()).resolves.toBeUndefined(), LIMIT_MS, 'the close')
    })

    it('works from inside a listener during an applied event', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      const input = hub.attach({ id: 'input', kind: 'input' })
      const watcher = hub.attach({ id: 'watcher', kind: 'output' })
      hub.start()
      let closing: Promise<void> | undefined
      watcher.subscribe((event) => {
        if (event.type === 'applied') {
          closing = server.close()
        }
      })
      await within(input.submit({ type: 'time/advance', payload: { ms: 10 } }), LIMIT_MS, 'the input')
      expect(closing).toBeDefined()
      await within(expect(closing).resolves.toBeUndefined(), LIMIT_MS, 'the close')
      expect(hub.status).toBe('stopped')
    })

    it('works from inside a listener of the event stopping', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      const watcher = hub.attach({ id: 'watcher', kind: 'output' })
      hub.start()
      const link = await open(server)
      const stoppings: string[] = []
      link.ports.viewer.subscribe((event) => {
        if (event.type === 'stopping') {
          stoppings.push(event.type)
        }
      })
      const port = portOf(server)
      let closing: Promise<void> | undefined
      watcher.subscribe((event) => {
        if (event.type === 'stopping') {
          closing = server.close()
        }
      })
      hub.stop()
      expect(closing).toBeDefined()
      await within(expect(closing).resolves.toBeUndefined(), LIMIT_MS, 'the close')
      await within(link.closed, LIMIT_MS, 'the close of the link')
      expect(hub.status).toBe('stopped')
      expect(stoppings).toEqual(['stopping'])
      expect(await canListen(port)).toBe(true)
    })

    it('works after hub.stop in the same listener of an applied event', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      const input = hub.attach({ id: 'input', kind: 'input' })
      const watcher = hub.attach({ id: 'watcher', kind: 'output' })
      hub.start()
      const port = portOf(server)
      let closing: Promise<void> | undefined
      watcher.subscribe((event) => {
        if (event.type === 'applied') {
          hub.stop()
          closing = server.close()
        }
      })
      await within(input.submit({ type: 'time/advance', payload: { ms: 10 } }), LIMIT_MS, 'the input')
      expect(closing).toBeDefined()
      await within(expect(closing).resolves.toBeUndefined(), LIMIT_MS, 'the close')
      expect(hub.status).toBe('stopped')
      expect(await canListen(port)).toBe(true)
    })

    it('works after hub.stop in another listener of the same applied event', async () => {
      setup()
      const hub = makeHub()
      const server = await serve(hub)
      const input = hub.attach({ id: 'input', kind: 'input' })
      const first = hub.attach({ id: 'first', kind: 'output' })
      const second = hub.attach({ id: 'second', kind: 'output' })
      hub.start()
      const port = portOf(server)
      let closing: Promise<void> | undefined
      first.subscribe((event) => {
        if (event.type === 'applied') {
          hub.stop()
        }
      })
      second.subscribe((event) => {
        if (event.type === 'applied') {
          closing = server.close()
        }
      })
      await within(input.submit({ type: 'time/advance', payload: { ms: 10 } }), LIMIT_MS, 'the input')
      expect(closing).toBeDefined()
      await within(expect(closing).resolves.toBeUndefined(), LIMIT_MS, 'the close')
      expect(hub.status).toBe('stopped')
      expect(await canListen(port)).toBe(true)
    })
  })

  it('refuses a named input type on a real link, and accepts each other type', async () => {
    const hub = makeHub()
    const server = await within(
      serveHub(hub, { port: 0, refusedInputs: ['time/advance'] }),
      LIMIT_MS,
      'the start of the server',
    )
    servers.push(server)
    hub.start()
    const socket = new WebSocket(server.linkUrl)
    sockets.push(socket)
    const opened = webSocketChannel(socket).then((channel) =>
      openLink(channel, [{ id: 'viewer-input', kind: 'input' }]),
    )
    const link = await within(opened, LIMIT_MS, 'the open of a link')
    links.push(link)
    const advance = link.ports['viewer-input'].submit({ type: 'time/advance', payload: { ms: 10 } })
    const refused = await within(advance, LIMIT_MS, 'the input')
    expect(refused).toMatchObject({ ok: false, reason: 'not-permitted' })
    expect(hub.record()).toHaveLength(0)
    const run = link.ports['viewer-input'].submit({ type: 'time/set-running', payload: { running: true } })
    const accepted = await within(run, LIMIT_MS, 'the input')
    expect(accepted.ok).toBe(true)
  })

  describe('the inputs of the task runner', () => {
    const TASK_INPUTS = ['tasks/result', 'tasks/progress', 'tasks/stop', 'tasks/interrupt']
    const tasks: ModelSubsystem<null> = { id: 'tasks', inputs: TASK_INPUTS, initial: null, apply: (part) => part }

    const connect = async (options: Partial<ServeHubOptions>, id: string) => {
      const hub = createHub({ subsystems: [createTime(), createStore({ model }), tasks] })
      const server = await within(serveHub(hub, { port: 0, ...options }), LIMIT_MS, 'the start of the server')
      servers.push(server)
      hub.start()
      const socket = new WebSocket(server.linkUrl)
      sockets.push(socket)
      const opened = webSocketChannel(socket).then((channel) => openLink(channel, [{ id, kind: 'input' }]))
      const link = await within(opened, LIMIT_MS, 'the open of a link')
      links.push(link)
      return { hub, port: link.ports[id] }
    }

    it.each(['viewer-input', 'task-runner'])(
      'refuses result, progress, and interrupt for the client %s',
      async (id) => {
        const { hub, port } = await connect({}, id)
        for (const type of ['tasks/result', 'tasks/progress', 'tasks/interrupt']) {
          expect(
            await within(port.submit({ type, payload: { component: 'c', seq: 1 } }), LIMIT_MS, 'the input'),
          ).toEqual({
            ok: false,
            reason: 'not-permitted',
            problems: [{ message: `The link does not permit the input ${type}.` }],
          })
        }
        expect(hub.record()).toHaveLength(0)
      },
    )

    it('accepts tasks/stop', async () => {
      const { hub, port } = await connect({}, 'viewer-input')
      expect(
        (await within(port.submit({ type: 'tasks/stop', payload: { component: 'c' } }), LIMIT_MS, 'the input')).ok,
      ).toBe(true)
      expect(hub.record().map((input) => input.type)).toEqual(['tasks/stop'])
    })

    it('adds the option refusedInputs to the task inputs', async () => {
      const { hub, port } = await connect({ refusedInputs: ['time/advance'] }, 'viewer-input')
      expect(
        await within(port.submit({ type: 'time/advance', payload: { ms: 10 } }), LIMIT_MS, 'the input'),
      ).toMatchObject({
        reason: 'not-permitted',
      })
      expect(
        await within(port.submit({ type: 'tasks/result', payload: { component: 'c', seq: 1 } }), LIMIT_MS, 'the input'),
      ).toMatchObject({
        reason: 'not-permitted',
      })
      expect(hub.record()).toHaveLength(0)
    })
  })

  it('runs the example of the README', async () => {
    setup()
    const { serveHub: fromPackage } = await import('./index.js')
    const example = async () => {
      const hub = createHub({ subsystems: [createStore({ model })] })
      const server = await fromPackage(hub, { port: 0 })
      hub.start()
      const result = server.linkUrl
      await within(server.close(), LIMIT_MS, 'the close')
      return result
    }
    expect(await within(example(), LIMIT_MS, 'the example')).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
  })
})
