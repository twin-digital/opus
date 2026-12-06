import { fileURLToPath } from 'node:url'
import type { ClockTimer } from '@thrashplay/wishem-clock'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { LINK_PROTOCOL_VERSION, LinkRefusedError, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startProductConstruct } from './product-construct.js'
import type { ProductConstruct, ProductConstructOptions } from './product-construct.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SCRIPTS_FOLDER = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const WAIT_LIMIT_MS = 3000

let model: Model
let scripts: readonly LoadedScript[]

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
  scripts = await loadScripts(SCRIPTS_FOLDER)
})

/**
 * A timer that never fires.
 */
const idleTimer: ClockTimer = { start: () => () => undefined }

const sorted = (call: readonly string[] | undefined) => [...(call ?? [])].sort()

describe('the option onLinkSubsystems', () => {
  let constructs: ProductConstruct[]
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let calls: string[][]
  let listeners: (() => void)[]

  beforeEach(() => {
    constructs = []
    sockets = []
    links = []
    calls = []
    listeners = []
  })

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
  })

  const begin = async (options: Partial<ProductConstructOptions> = {}) => {
    const construct = await startProductConstruct({
      id: 'play',
      model,
      scripts,
      running: false,
      timer: idleTimer,
      onLinkSubsystems: (ids) => {
        calls.push([...ids])
        for (const listener of [...listeners]) {
          listener()
        }
      },
      ...options,
    })
    constructs.push(construct)
    return construct
  }

  /**
   * Resolves when the condition holds after a call of the callback. Rejects after its own limit.
   */
  const untilCalls = async (condition: () => boolean) =>
    new Promise<void>((resolve, reject) => {
      if (condition()) {
        resolve()
        return
      }
      const stop = () => {
        clearTimeout(timer)
        listeners = listeners.filter((listener) => listener !== check)
      }
      const check = () => {
        if (condition()) {
          stop()
          resolve()
        }
      }
      const timer = setTimeout(() => {
        stop()
        reject(
          new Error(
            `No matching call of onLinkSubsystems within ${String(WAIT_LIMIT_MS)} ms: ${JSON.stringify(calls)}`,
          ),
        )
      }, WAIT_LIMIT_MS)
      listeners.push(check)
    })

  const open = async (construct: ProductConstruct, ids: string[]) => {
    const socket = new WebSocket(construct.linkUrl)
    sockets.push(socket)
    const link = await openLink(
      await webSocketChannel(socket),
      ids.map((id) => ({ id, kind: id.endsWith('-view') ? ('output' as const) : ('input' as const) })),
    )
    links.push(link)
    return link
  }

  it('gives no call before a client attaches', async () => {
    await begin()
    expect(calls).toEqual([])
  })

  it('gives one call with both IDs of a client with two subsystems', async () => {
    const construct = await begin()
    await open(construct, ['page-view', 'page-input'])
    await untilCalls(() => calls.some((call) => call.length === 2))
    expect(sorted(calls.at(-1))).toEqual(['page-input', 'page-view'])
    expect(calls.filter((call) => call.length === 2)).toHaveLength(1)
  })

  it('gives a call with no ID when the client closes', async () => {
    const construct = await begin()
    const link = await open(construct, ['page-view', 'page-input'])
    link.close()
    await untilCalls(() => calls.at(-1)?.length === 0)
    expect(calls.at(-1)).toEqual([])
  })

  it('gives the union of two clients', async () => {
    const construct = await begin()
    await open(construct, ['a-view'])
    await open(construct, ['b-view'])
    expect(sorted(calls.at(-1))).toEqual(['a-view', 'b-view'])
  })

  it('never gives the clock or a script subsystem', async () => {
    const construct = await begin()
    await open(construct, ['a-view'])
    expect(calls.flat()).toEqual(['a-view'])
  })

  it('gives the sequence of calls of a hello that the hub refuses, and leaves no ID', async () => {
    const construct = await begin()
    await open(construct, ['x-view'])
    calls.length = 0
    const socket = new WebSocket(construct.linkUrl)
    sockets.push(socket)
    const refused = await openLink(await webSocketChannel(socket), [
      { id: 'new-view', kind: 'output' },
      { id: 'x-view', kind: 'output' },
    ]).catch((error: unknown) => error)
    expect(refused).toBeInstanceOf(LinkRefusedError)
    expect((refused as LinkRefusedError).reason).toBe('id-in-use')
    await untilCalls(() => calls.length >= 2)
    expect(calls.map(sorted)).toEqual([['new-view', 'x-view'], ['x-view']])
    links[0].close()
    await untilCalls(() => calls.length >= 3)
    expect(calls.map(sorted)).toEqual([['new-view', 'x-view'], ['x-view'], []])
  })

  it('leaves no ID of the clock after the hub refuses a hello with it', async () => {
    const construct = await begin()
    const socket = new WebSocket(construct.linkUrl)
    sockets.push(socket)
    const refused = await openLink(await webSocketChannel(socket), [{ id: 'clock', kind: 'input' }]).catch(
      (error: unknown) => error,
    )
    expect(refused).toBeInstanceOf(LinkRefusedError)
    expect((refused as LinkRefusedError).reason).toBe('id-in-use')
    expect(calls).toEqual([])
    const link = await open(construct, ['a-view'])
    await untilCalls(() => calls.length >= 1)
    expect(calls).toEqual([['a-view']])
    link.close()
    await untilCalls(() => calls.length >= 2)
    expect(calls).toEqual([['a-view'], []])
  })

  it('answers a hello after one input with the seq and status of the hub', async () => {
    const construct = await begin()
    const link = await open(construct, ['a-input'])
    expect(await link.ports['a-input'].submit(timeInputs.setRunning(true))).toMatchObject({ ok: true })
    const { seq } = construct.hub
    expect(seq).toBeGreaterThan(0)
    const socket = new WebSocket(construct.linkUrl)
    sockets.push(socket)
    const welcome = await new Promise<unknown>((resolve, reject) => {
      socket.addEventListener('open', () => {
        socket.send(
          JSON.stringify({
            t: 'hello',
            protocol: LINK_PROTOCOL_VERSION,
            subsystems: [{ id: 'b-input', kind: 'input' }],
          }),
        )
      })
      socket.addEventListener('message', (event) => {
        resolve(JSON.parse(String(event.data)))
      })
      socket.addEventListener('error', () => {
        reject(new Error('The socket failed.'))
      })
    })
    expect(welcome).toMatchObject({ t: 'welcome', seq, status: construct.hub.status })
  })

  it('serves a client as before with no option', async () => {
    const construct = await begin({ onLinkSubsystems: undefined })
    const link = await open(construct, ['a-input'])
    expect(await link.ports['a-input'].submit(timeInputs.setRunning(true))).toMatchObject({ ok: true })
    expect(calls).toEqual([])
  })
})
