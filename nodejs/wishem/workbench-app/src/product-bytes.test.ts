// @vitest-environment node
// The plugin `productBytesPlugin` with a real HTTP server, and a manager with a fake reader.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ViteDevServer } from 'vite'
import type { ConstructManager } from '@thrashplay/wishem-construct-manager/node'
import { productBytesPlugin } from '../scripts/product-bytes.ts'

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const DATA = new Uint8Array([1, 2, 3, 4])
const PNG = { mediaType: 'image/png', size: 4 }
const FETCH_MS = 5000

interface Fixture {
  /**
   * The part `product-bytes` of the workbench hub.
   */
  workbench: unknown
  /**
   * The part `bytes` of play, as the reader gives it.
   */
  play: () => unknown
  data: Map<string, Uint8Array>
  /**
   * Gives the failure of `read(hash)`.
   */
  readFails: boolean
  running: ReadonlyMap<string, unknown> | 'throws'
  manager: boolean
}

describe('the plugin of the bytes of the product constructs', () => {
  let server: Server
  let base = ''
  let fixture: Fixture
  const rejections: unknown[] = []
  const onRejection = (reason: unknown) => {
    rejections.push(reason)
  }

  const start = async () => {
    const plugin = productBytesPlugin(
      () =>
        fixture.manager ?
          ({
            get running() {
              if (fixture.running === 'throws') {
                throw new Error('the manager failed')
              }
              return fixture.running
            },
          } as unknown as ConstructManager)
        : undefined,
      {
        entries: () => fixture.workbench as never,
        read: (hash) => {
          if (fixture.readFails) {
            return Promise.reject(new Error('the read failed'))
          }
          return Promise.resolve(fixture.data.get(hash))
        },
      },
    )
    let middleware: ((request: IncomingMessage, response: ServerResponse, next: () => void) => unknown) | undefined
    ;(plugin.configureServer as (server: ViteDevServer) => void)({
      middlewares: {
        use: (handler: typeof middleware) => {
          middleware = handler
        },
      },
    } as unknown as ViteDevServer)
    server = createServer((request, response) => {
      void middleware?.(request, response, () => {
        response.writeHead(200, { 'Content-Type': 'text/plain' })
        response.end('page')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
  }

  const get = (path: string, init: RequestInit = {}) =>
    fetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(FETCH_MS) })

  const play = (bytes: unknown) => new Map([['play', { reader: { read: () => ({ bytes }) } }]])

  beforeEach(async () => {
    rejections.length = 0
    process.on('unhandledRejection', onRejection)
    fixture = {
      workbench: { [H1]: PNG },
      play: () => ({}),
      data: new Map([[H1, DATA]]),
      readFails: false,
      running: play({ [H1]: PNG }),
      manager: true,
    }
    await start()
  })

  afterEach(async () => {
    process.off('unhandledRejection', onRejection)
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve()
      })
      server.closeAllConnections()
    })
    expect(rejections).toEqual([])
  })

  it('gives the bytes of a running construct, and passes another path on', async () => {
    const found = await get(`/constructs/play/bytes/${H1}`)
    expect(found.status).toBe(200)
    expect(found.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(new Uint8Array(await found.arrayBuffer())).toEqual(DATA)
    expect(await (await get('/index.html')).text()).toBe('page')
    expect(await (await get('/constructs/play/link')).text()).toBe('page')
  })

  it('gives 404 with no-store for a construct that does not run, a bad ID, or no manager', async () => {
    for (const path of [`/constructs/other/bytes/${H1}`, `/constructs/%zz/bytes/${H1}`]) {
      const response = await get(path)
      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control')).toBe('no-store')
    }
    fixture.manager = false
    expect((await get(`/constructs/play/bytes/${H1}`)).status).toBe(404)
  })

  it('uses the media type of product-bytes, not the one of play', async () => {
    fixture.running = play({ [H1]: { mediaType: 'text/html', size: 4 } })
    const response = await get(`/constructs/play/bytes/${H1}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
  })

  it('gives the bytes of play for a hash that product-bytes does not have', async () => {
    fixture.workbench = {}
    const response = await get(`/constructs/play/bytes/${H1}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
  })

  it.each([
    ['null', null],
    ['a text', 'text'],
    ['a null value', { [H2]: null }],
    ['a media type that is a number', { [H2]: { mediaType: 5 } }],
    ['a media type with a line break', { [H2]: { mediaType: 'image/png\r\nX-Evil: 1' } }],
  ])('gives 404 for a part bytes that is %s, and 200 on the next request', async (_name, bytes) => {
    fixture.workbench = {}
    fixture.data.set(H2, DATA)
    fixture.running = play(bytes)
    const response = await get(`/constructs/play/bytes/${H2}`)
    expect(response.status).toBe(404)
    expect(response.headers.get('x-evil')).toBeNull()
    fixture.running = play({ [H2]: PNG })
    expect((await get(`/constructs/play/bytes/${H2}`)).status).toBe(200)
  })

  it('gives 503 for a reader that throws, and 200 on the next request', async () => {
    fixture.workbench = {}
    fixture.running = new Map([
      [
        'play',
        {
          reader: {
            read: () => {
              throw new Error('the reader failed')
            },
          },
        },
      ],
    ])
    expect((await get(`/constructs/play/bytes/${H1}`)).status).toBe(503)
    fixture.running = play({ [H1]: PNG })
    expect((await get(`/constructs/play/bytes/${H1}`)).status).toBe(200)
  })

  it('gives 503 for a handler that rejects, and the process continues', async () => {
    fixture.running = 'throws'
    const response = await get(`/constructs/play/bytes/${H1}`)
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'The bytes cannot be read now' })
    fixture.running = play({ [H1]: PNG })
    expect((await get(`/constructs/play/bytes/${H1}`)).status).toBe(200)
  })

  it('gives 503 when the read fails', async () => {
    fixture.readFails = true
    expect((await get(`/constructs/play/bytes/${H1}`)).status).toBe(503)
  })

  it('answers HEAD with no body, 405 for POST, and 403 for a foreign origin', async () => {
    const head = await get(`/constructs/play/bytes/${H1}`, { method: 'HEAD' })
    expect(head.status).toBe(200)
    expect(await head.text()).toBe('')
    expect((await get(`/constructs/play/bytes/${H1}`, { method: 'POST' })).status).toBe(405)
    expect((await get(`/constructs/play/bytes/${H1}`, { headers: { Origin: 'https://example.com' } })).status).toBe(403)
  })
})
