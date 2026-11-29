import { createServer, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TIME_ID, timeInputs, type ClockTimer, type TimePart } from '@thrashplay/wishem-clock'
import { COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY, behaviors } from '@thrashplay/wishem-sample-product'
import { createStore, type FieldValue, type Model } from '@thrashplay/wishem-core'
import { readModelFolder, serveHub } from '@thrashplay/wishem-host-nodejs'
import { createHub, hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { HubServer } from '@thrashplay/wishem-host-nodejs'
import type { Hub, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createProductHub, startProductClock, startProductConstruct } from './product-construct.js'
import type { ProductConstruct, ProductConstructOptions } from './product-construct.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

/** A timer that the test calls, and a source of real time that the test sets. */
const makeClock = () => {
  let callback: (() => void) | undefined
  const intervals: number[] = []
  let active = 0
  let time = 0
  const timer: ClockTimer = {
    start: (next, intervalMs) => {
      callback = next
      intervals.push(intervalMs)
      active += 1
      return () => {
        active -= 1
      }
    },
  }
  return {
    timer,
    now: () => time,
    /** Moves real time by `ms` and calls the timer one time. */
    fire: (ms: number) => {
      time += ms
      callback?.()
    },
    intervals,
    get active() {
      return active
    },
  }
}

const countOf = (hub: Hub): FieldValue | undefined =>
  (hub.read().store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const timeOf = (hub: Hub) => hub.read()[TIME_ID] as TimePart

const portOf = (construct: ProductConstruct) => Number(new URL(construct.linkUrl).port)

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

describe('startProductConstruct', () => {
  let constructs: ProductConstruct[]
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let servers: HubServer[]
  let folder: string

  const start = async (clock: ReturnType<typeof makeClock>, options: Partial<ProductConstructOptions> = {}) => {
    const construct = await startProductConstruct({
      id: 'play',
      model,
      behaviors,
      running: true,
      timer: clock.timer,
      now: clock.now,
      ...options,
    })
    constructs.push(construct)
    return construct
  }

  const open = async (construct: ProductConstruct, subsystem: { id: string; kind: 'input' | 'output' }) => {
    const socket = new WebSocket(construct.linkUrl)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket), [subsystem])
    links.push(link)
    return link.ports[subsystem.id]
  }

  afterEach(async () => {
    for (const link of links) {
      link.close()
    }
    for (const socket of sockets) {
      socket.close()
    }
    for (const construct of constructs) {
      await construct.close()
    }
    for (const server of servers) {
      await server.close()
    }
    await rm(folder, { recursive: true, force: true })
  })

  const reset = async () => {
    constructs = []
    sockets = []
    links = []
    servers = []
    folder = await mkdtemp(join(tmpdir(), 'wishem-product-construct-'))
  }

  const setup = async () => {
    await reset()
    return makeClock()
  }

  it('joins the parts time and store, in this order, and the store holds the model', async () => {
    const construct = await start(await setup())
    expect(Object.keys(construct.hub.read())).toEqual(['time', 'store'])
    expect(construct.hub.read().store).toEqual({ ...model, assets: [] })
    expect(construct.hub.status).toBe('running')
    expect(construct.id).toBe('play')
  })

  it('gives the count 5 after five steps of 50 ms with the rules of the sample product', async () => {
    const clock = await setup()
    const construct = await start(clock)
    for (let i = 0; i < 5; i++) {
      clock.fire(50)
    }
    expect(countOf(construct.hub)).toBe(5)
    expect(timeOf(construct.hub).ticks).toBe(5)
  })

  it('keeps the count with no behaviors', async () => {
    const clock = await setup()
    const construct = await start(clock, { behaviors: undefined })
    for (let i = 0; i < 5; i++) {
      clock.fire(50)
    }
    expect(countOf(construct.hub)).toBe(0)
    expect(timeOf(construct.hub).ticks).toBe(5)
  })

  it('gives the ticks the source clock', async () => {
    const clock = await setup()
    const construct = await start(clock)
    clock.fire(50)
    expect(construct.hub.record().map((input) => input.source)).toEqual(['clock'])
  })

  it('gives the step of the clock to the timer, default 50 ms', async () => {
    const clock = await setup()
    await start(clock)
    await start(clock, { stepMs: 25 })
    expect(clock.intervals).toEqual([50, 25])
  })

  it('holds the step length 50 in the part time by default', async () => {
    const construct = await start(await setup())
    expect(timeOf(construct.hub).stepMs).toBe(50)
  })

  it('holds the step length 500 in the part time and gets ticks of 500 ms', async () => {
    const clock = await setup()
    const construct = await start(clock, { stepMs: 500 })
    clock.fire(500)
    expect(timeOf(construct.hub)).toMatchObject({ stepMs: 500, ticks: 1, now: 500 })
    expect(clock.intervals).toEqual([500])
  })

  it('gives an error of a listener to onError', async () => {
    const clock = await setup()
    const errors: unknown[] = []
    const construct = await start(clock, { onError: (error) => errors.push(error) })
    construct.hub.attach({ id: 'probe', kind: 'output' }).subscribe(() => {
      throw new Error('listener failed')
    })
    clock.fire(50)
    expect(errors).toHaveLength(1)
    expect((errors[0] as Error).message).toBe('listener failed')
  })

  it('starts paused with running false: no tick', async () => {
    const clock = await setup()
    const construct = await start(clock, { running: false })
    clock.fire(500)
    expect(timeOf(construct.hub)).toMatchObject({ running: false, ticks: 0 })
    expect(countOf(construct.hub)).toBe(0)
  })

  it('gives a welcome to a client of linkUrl', async () => {
    const construct = await start(await setup())
    expect(construct.linkUrl).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    const port = await open(construct, { id: 'viewer', kind: 'output' })
    expect(port.read()).toEqual(construct.hub.read())
  })

  it('gives each request to the handler on the port of the link, and gives url', async () => {
    const construct = await start(await setup(), {
      handleRequest: (_request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/plain' })
        response.end('ok')
      },
    })
    expect(construct.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
    expect(new URL(construct.url).port).toBe(new URL(construct.linkUrl).port)
    const response = await fetch(`${construct.url}/`)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('ok')
    const port = await open(construct, { id: 'viewer', kind: 'output' })
    expect(port.read()).toEqual(construct.hub.read())
  })

  it('answers GET / at the address of the link with 404 when it has no handler', async () => {
    const construct = await start(await setup())
    expect((await fetch(`${construct.url}/`)).status).toBe(404)
  })

  it('refuses hub/rewind from a client with not-permitted and accepts time/advance', async () => {
    const construct = await start(await setup())
    const port = await open(construct, { id: 'client', kind: 'input' })
    const advance = await port.submit(timeInputs.advance(50))
    expect(advance).toMatchObject({ ok: true })
    const rewind = await port.submit(hubInputs.rewind(0))
    expect(rewind).toMatchObject({ ok: false, reason: 'not-permitted' })
    expect(timeOf(construct.hub).ticks).toBe(1)
  })

  it('lets the input port construct-manager rewind', async () => {
    const construct = await start(await setup())
    const manager = construct.hub.attach({ id: 'construct-manager', kind: 'input' })
    await manager.submit(timeInputs.advance(50))
    const result = await manager.submit(hubInputs.rewind(0))
    expect(result).toMatchObject({ ok: true })
    expect(timeOf(construct.hub).ticks).toBe(0)
  })

  it('rejects when two behaviors have one ID, and holds no timer', async () => {
    const clock = await setup()
    await expect(start(clock, { behaviors: [behaviors[0], behaviors[0]] })).rejects.toThrow(
      'Two behaviors have the id "sample-product/count".',
    )
    expect(clock.active).toBe(0)
  })

  it('gives the part time that advances, and a count larger than 0, with the behaviors', async () => {
    const clock = await setup()
    const construct = await start(clock)
    clock.fire(50)
    expect(countOf(construct.hub)).toBeGreaterThan(0)
    expect(timeOf(construct.hub).ticks).toBe(1)
  })

  it('refuses time/advance with invalid for a behavior that throws, and names it', async () => {
    const clock = await setup()
    const broken = {
      id: 'test/broken',
      componentType: COUNTER_TYPE,
      update: (): never => {
        throw new Error('it broke')
      },
    }
    const construct = await start(clock, { behaviors: [broken] })
    const port = await open(construct, { id: 'client', kind: 'input' })
    const result = await port.submit(timeInputs.advance(50))
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result).toMatchObject({
      problems: [{ path: ['behaviors', 'test/broken', expect.any(String), expect.any(String)] }],
    })
  })

  it('rejects when the clock fails to start, and releases the port', async () => {
    const clock = await setup()
    const ports: number[] = []
    const address = vi.spyOn(Server.prototype, 'address')
    try {
      const timer: ClockTimer = {
        start: () => {
          for (const result of address.mock.results) {
            ports.push((result.value as AddressInfo).port)
          }
          throw new Error('the timer failed')
        },
      }
      await expect(start(clock, { timer })).rejects.toThrow('the timer failed')
    } finally {
      address.mockRestore()
    }
    expect(ports).toHaveLength(1)
    expect(await canListen(ports[0])).toBe(true)
    const next = await serveHub(createHub({ subsystems: [createStore({ model })] }), { port: ports[0] })
    servers.push(next)
  })

  it('stops the clock, gives stopping to each link, releases the port, and gives the same promise', async () => {
    const clock = await setup()
    const construct = await start(clock)
    const port = await open(construct, { id: 'viewer', kind: 'output' })
    const events: string[] = []
    port.subscribe((event) => {
      events.push(event.type)
    })
    const number = portOf(construct)
    expect(clock.active).toBe(1)
    const first = construct.close()
    expect(construct.close()).toBe(first)
    await first
    expect(events).toContain('stopping')
    expect(clock.active).toBe(0)
    expect(await canListen(number)).toBe(true)
    const next = await serveHub(createHub({ subsystems: [createStore({ model })] }), { port: number })
    servers.push(next)
    expect(new URL(next.linkUrl).port).toBe(String(number))
  })

  describe('the option port', () => {
    const freePort = () =>
      new Promise<number>((resolve) => {
        const probe = createServer()
        probe.listen(0, '127.0.0.1', () => {
          const { port } = probe.address() as AddressInfo
          probe.close(() => {
            resolve(port)
          })
        })
      })

    it('serves the link on a free port that the option gives', async () => {
      const clock = await setup()
      const port = await freePort()
      const construct = await start(clock, { port })
      expect(construct.linkUrl).toBe(`ws://127.0.0.1:${port}/link`)
    })

    it('rejects with EADDRINUSE for a port in use, and leaves no timer and no open port', async () => {
      const clock = await setup()
      const first = await start(clock)
      const port = portOf(first)
      const second = makeClock()
      await expect(start(second, { id: 'check', port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
      expect(second.active).toBe(0)
      await first.close()
      expect(await canListen(port)).toBe(true)
    })

    it('gives a different port to two constructs with the default port', async () => {
      const clock = await setup()
      const play = await start(clock)
      const check = await start(makeClock(), { id: 'check' })
      expect(portOf(play)).not.toBe(portOf(check))
    })
  })

  it('writes no file', async () => {
    const clock = await setup()
    const previous = process.cwd()
    process.chdir(folder)
    try {
      const construct = await start(clock)
      for (let i = 0; i < 3; i++) {
        clock.fire(50)
      }
      const manager = construct.hub.attach({ id: 'construct-manager', kind: 'input' })
      await manager.submit(hubInputs.rewind(1))
      await construct.close()
      expect(await readdir(folder)).toEqual([])
    } finally {
      process.chdir(previous)
    }
  })
})

describe('a start whose clock cannot start (#685)', () => {
  const failingTimer: ClockTimer = {
    start: () => {
      throw new Error('The timer cannot start.')
    },
  }

  it('closes the clock port', () => {
    const hub = createProductHub({ model, behaviors, running: true })
    hub.start()
    expect(() => startProductClock(hub, { stepMs: 50, timer: failingTimer })).toThrow('The timer cannot start.')
    expect(() => hub.attach({ id: 'clock', kind: 'input' })).not.toThrow()
    hub.stop()
  })

  it('rejects startProductConstruct and frees the port of the link', async () => {
    const probe = createServer()
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
    const { port } = probe.address() as AddressInfo
    await new Promise<void>((resolve) => {
      probe.close(() => {
        resolve()
      })
    })
    await expect(
      startProductConstruct({ id: 'play', model, behaviors, running: true, port, timer: failingTimer }),
    ).rejects.toThrow('The timer cannot start.')
    expect(await canListen(port)).toBe(true)
  })
})

describe('startProductClock', () => {
  it('stops the clock and closes the clock port on stop', () => {
    const clock = makeClock()
    const hub = createProductHub({ model, behaviors, running: true })
    hub.start()
    const started = startProductClock(hub, { stepMs: 50, timer: clock.timer, now: clock.now })
    expect(clock.active).toBe(1)
    expect(() => hub.attach({ id: 'clock', kind: 'input' })).toThrow()
    started.stop()
    expect(clock.active).toBe(0)
    expect(() => hub.attach({ id: 'clock', kind: 'input' })).not.toThrow()
    hub.stop()
  })
})
