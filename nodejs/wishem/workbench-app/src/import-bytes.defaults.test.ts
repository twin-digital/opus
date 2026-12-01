// @vitest-environment node
/**
 * Tests the default limits of the import route: 32 MiB, 30 s, and two imports. The server gets no `limits`.
 * Each wait has 5 s, and the longest test has 3 waits (15 s). The test timeout is 30 s, and the hook timeout is 5 s.
 * The file runs in less than 2 s. The test of the 30 s reads the constant and does not wait for it.
 */
import { request } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_IMPORT_LIMITS } from '../scripts/import-bytes.js'
import { IMPORT_ORIGIN, IMPORT_WAIT_MS, pngHeader, startImportServer, type ImportServer } from './test/import-http.js'

vi.setConfig({ testTimeout: 30_000, hookTimeout: 5000 })

const MIB_32 = 33_554_432
const PNG = pngHeader(2, 2)

let server: ImportServer | undefined
let sockets: { destroy: () => void }[] = []
afterEach(async () => {
  sockets.forEach((socket) => {
    socket.destroy()
  })
  sockets = []
  await server?.close()
  server = undefined
})

const within = <T>(promise: Promise<T>, what: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, IMPORT_WAIT_MS)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Opens a request to the route and gives the request and the promise of the status (0 for no answer).
 */
const open = (contentLength: number) => {
  const req = request(`${server?.url ?? ''}/import?name=ring.png`, {
    method: 'POST',
    headers: { Origin: IMPORT_ORIGIN, 'Content-Type': 'image/png', 'Content-Length': contentLength },
    agent: false,
  })
  req.on('socket', (socket) => sockets.push(socket))
  const status = new Promise<number>((resolve) => {
    req.on('response', (response) => {
      response.resume()
      resolve(response.statusCode ?? 0)
    })
    req.on('error', () => {
      resolve(0)
    })
  })
  return { req, status }
}

describe('the import route: the default limits', () => {
  it('takes a body of 32 MiB and refuses a Content-Length of 32 MiB and 1 byte', async () => {
    server = await startImportServer()
    const exact = open(MIB_32)
    exact.req.end(Buffer.concat([PNG, Buffer.alloc(MIB_32 - PNG.length)]))
    expect(await within(exact.status, 'the body of 32 MiB')).toBe(200)

    const over = open(MIB_32 + 1)
    over.req.flushHeaders()
    expect(await within(over.status, 'the refusal')).toBe(413)
    expect(server.puts).toHaveLength(1)
  })

  it('gives 429 for a third request while two bodies are held', async () => {
    server = await startImportServer()
    const held = [open(PNG.length), open(PNG.length)]
    for (const sent of held) {
      sent.req.write(PNG.subarray(0, 4))
    }
    await within(server.received(2), 'both bodies')
    const third = open(PNG.length)
    third.req.end(PNG)
    expect(await within(third.status, 'the third request')).toBe(429)
  })

  it('has the default of 30 s for the body', () => {
    expect(DEFAULT_IMPORT_LIMITS).toEqual({ maxBytes: MIB_32, bodyMs: 30_000, maxActive: 2 })
  })
})
