// Test support: a real `http` server on port 0 with the import plugin, and a `put` that records its calls.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { crc32 } from 'node:zlib'
import type { PutBytesOptions, PutBytesResult, StoredBytes } from '@thrashplay/wishem-host-nodejs'
import type { ImportLimits } from '../../scripts/import-bytes.js'
import { importPlugin } from '../../scripts/import-bytes.js'

/**
 * The limit of each wait of a test: the expected time is less than 1 second.
 */
export const IMPORT_WAIT_MS = 5000
export const IMPORT_ORIGIN = 'http://127.0.0.1:5173'

const chunk = (type: string, body: Buffer) => {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0)
  return Buffer.concat([head, body, crc])
}

/**
 * The bytes of a PNG that has only the header (`IHDR`) of the given size.
 */
export const pngHeader = (width: number, height: number): Uint8Array<ArrayBuffer> => {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  return Uint8Array.from(
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header)]),
  )
}

const u16be = (value: number) => [(value >> 8) & 255, value & 255]
const u24le = (value: number) => [value & 255, (value >> 8) & 255, (value >> 16) & 255]
const ascii = (text: string) => [...Buffer.from(text, 'latin1')]

/**
 * The bytes of a JPEG that has only the header (`JFIF` and a frame) of the given size.
 */
export const jpegHeader = (width: number, height: number): Uint8Array<ArrayBuffer> =>
  new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    ...u16be(16),
    ...ascii('JFIF'),
    0,
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    0xc0,
    ...u16be(17),
    8,
    ...u16be(height),
    ...u16be(width),
    3,
    1,
    0x22,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
    0xff,
    0xd9,
  ])

/**
 * The bytes of a WebP that has only the extended header (`VP8X`) of the given size.
 */
export const webpHeader = (width: number, height: number): Uint8Array<ArrayBuffer> =>
  new Uint8Array([
    ...ascii('RIFF'),
    22,
    0,
    0,
    0,
    ...ascii('WEBPVP8X'),
    10,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    ...u24le(width - 1),
    ...u24le(height - 1),
  ])

export interface PutCall {
  data: Uint8Array
  options: PutBytesOptions | undefined
}

export interface ImportServer {
  /**
   * The base URL, `http://127.0.0.1:<port>`.
   */
  url: string
  /**
   * Each call of `put`.
   */
  puts: PutCall[]
  /**
   * Each call of `put` of the workbench byte storage.
   */
  workbenchPuts: PutCall[]
  /**
   * The paths that the plugin passed to `next`.
   */
  nexts: string[]
  /**
   * The lines of the log of the plugin.
   */
  logs: string[]
  /**
   * The values of each `unhandledRejection` of the process.
   */
  unhandled: unknown[]
  /**
   * Resolves when n requests have had a first byte of the body at the server.
   */
  received: (n: number) => Promise<void>
  /**
   * Resolves when n requests have closed at the server.
   */
  closed: (n: number) => Promise<void>
  close: () => Promise<void>
}

export interface ImportServerOptions {
  put?: StoredBytes['put']
  /**
   * The `put` of the workbench byte storage.
   */
  workbenchPut?: StoredBytes['put']
  /**
   * No product: the source gives `undefined`.
   */
  noProduct?: boolean
  limits?: Partial<ImportLimits>
}

/**
 * A count that gives a promise for each wanted value.
 */
const counter = () => {
  let count = 0
  const waiting: { count: number; resolve: () => void }[] = []
  return {
    add: () => {
      count += 1
      waiting
        .filter((item) => item.count <= count)
        .forEach((item) => {
          item.resolve()
        })
    },
    until: (n: number) =>
      new Promise<void>((resolve) => {
        if (count >= n) {
          resolve()
        } else {
          waiting.push({ count: n, resolve })
        }
      }),
  }
}

const okPut = (data: Uint8Array): Promise<PutBytesResult> =>
  Promise.resolve({ ok: true, hash: 'sha256-test', entry: { mediaType: 'image/png', size: data.length } })

/**
 * Starts a server on port 0 that gives each request to the middleware of the plugin.
 */
export const startImportServer = async (options: ImportServerOptions = {}): Promise<ImportServer> => {
  const puts: PutCall[] = []
  const workbenchPuts: PutCall[] = []
  const nexts: string[] = []
  const logs: string[] = []
  const unhandled: unknown[] = []
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason)
  }
  process.on('unhandledRejection', onUnhandled)
  const put = options.put ?? okPut
  const source = () =>
    options.noProduct === true ?
      undefined
    : {
        put: (data: Uint8Array, putOptions?: PutBytesOptions) => {
          puts.push({ data, options: putOptions })
          return put(data, putOptions)
        },
      }
  const workbenchPut = options.workbenchPut ?? okPut
  const workbench = () => ({
    put: (data: Uint8Array, putOptions?: PutBytesOptions) => {
      workbenchPuts.push({ data, options: putOptions })
      return workbenchPut(data, putOptions)
    },
  })
  const plugin = importPlugin(source, {
    workbench,
    log: (line) => logs.push(line),
    ...(options.limits === undefined ? {} : { limits: options.limits }),
  })
  let middleware: (request: IncomingMessage, response: ServerResponse, next: () => void) => void = () => undefined
  const configure = plugin.configureServer as (server: unknown) => void
  configure({
    middlewares: {
      use: (callback: typeof middleware) => {
        middleware = callback
      },
    },
  })
  const data = counter()
  const closes = counter()
  const server: Server = createServer((request, response) => {
    middleware(request, response, () => {
      nexts.push(request.url ?? '')
      response.writeHead(404, { 'Content-Type': 'text/plain' })
      response.end('next')
    })
    request.once('data', data.add)
    response.once('close', () => {
      closes.add()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${String(port)}`,
    puts,
    workbenchPuts,
    nexts,
    logs,
    unhandled,
    received: data.until,
    closed: closes.until,
    close: async () => {
      process.off('unhandledRejection', onUnhandled)
      const closed = new Promise<void>((resolve) =>
        server.close(() => {
          resolve()
        }),
      )
      server.closeAllConnections()
      await closed
    },
  }
}

/**
 * The headers of a correct import request.
 */
export const importHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  Origin: IMPORT_ORIGIN,
  'Content-Type': 'image/png',
  ...extra,
})

/**
 * A `fetch` with a time limit.
 */
export const send = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(3000) })
