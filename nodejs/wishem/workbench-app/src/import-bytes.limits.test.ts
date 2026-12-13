// @vitest-environment node
/**
 * Tests the limits of the import route with limits of the test and `http.request`. A body or a `put` is held at a
 * promise of the test. Each wait has 5 s, and the longest test has 6 waits (30 s). The test timeout is 40 s (the sum,
 * and 10 s for the start and the actions), and the hook timeout is 5 s. The file runs in less than 10 s.
 */
import { request, type IncomingHttpHeaders } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PutBytesResult } from '@thrashplay/wishem-host-nodejs'
import { IMPORT_ORIGIN, IMPORT_WAIT_MS, pngHeader, startImportServer, type ImportServer } from './test/import-http.js'

vi.setConfig({ testTimeout: 40_000, hookTimeout: 5000 })

const PNG = pngHeader(2, 2)
const OK: PutBytesResult = { ok: true, hash: 'sha256-test', entry: { mediaType: 'image/png', size: PNG.length } }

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

interface Sent {
  req: ReturnType<typeof request>
  /**
   * The status, the headers, and the body of the answer. Resolves with status 0 when there is no answer.
   */
  done: Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>
  /**
   * Resolves when the connection closes.
   */
  closed: Promise<void>
}

/**
 * Opens a request to the route. The caller writes the body and ends it.
 */
const open = (headers: Record<string, string | number> = {}): Sent => {
  const req = request(`${server?.url ?? ''}/import?name=ring.png`, {
    method: 'POST',
    headers: { Origin: IMPORT_ORIGIN, 'Content-Type': 'image/png', ...headers },
    agent: false,
  })
  let closed = Promise.resolve()
  req.on('socket', (socket) => {
    sockets.push(socket)
    closed = new Promise<void>((resolve) =>
      socket.once('close', () => {
        resolve()
      }),
    )
  })
  const done = new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((resolve) => {
    req.on('response', (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (text: string) => (body += text))
      response.on('end', () => {
        resolve({ status: response.statusCode ?? 0, headers: response.headers, body })
      })
      response.on('error', () => {
        resolve({ status: response.statusCode ?? 0, headers: response.headers, body })
      })
    })
    req.on('error', () => {
      resolve({ status: 0, headers: {}, body: '' })
    })
  })
  return {
    req,
    done,
    closed: new Promise<void>(
      (resolve) =>
        void Promise.resolve()
          .then(() => closed)
          .then(resolve),
    ),
  }
}

const whole = (headers: Record<string, string | number> = {}) => {
  const sent = open({ 'Content-Length': PNG.length, ...headers })
  sent.req.end(PNG)
  return sent
}

/**
 * A `put` that waits for `release`. `until(n)` resolves when `put` has n calls, `ended` when a call returns.
 */
const heldPut = () => {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let calls = 0
  let ends: () => void = () => undefined
  const ended = new Promise<void>((resolve) => {
    ends = resolve
  })
  const waiting: { count: number; resolve: () => void }[] = []
  return {
    put: async (): Promise<PutBytesResult> => {
      calls += 1
      waiting
        .filter((item) => item.count <= calls)
        .forEach((item) => {
          item.resolve()
        })
      await gate
      ends()
      return OK
    },
    release: () => {
      release()
    },
    ended: () => within(ended, 'put ends'),
    until: (n: number) =>
      within(
        new Promise<void>((resolve) => {
          if (calls >= n) {
            resolve()
          } else {
            waiting.push({ count: n, resolve })
          }
        }),
        `put ${String(n)}`,
      ),
  }
}

describe('the import route: the limits of the size', () => {
  it('5: refuses a Content-Length over the limit with no body sent', async () => {
    server = await startImportServer({ limits: { maxBytes: 100 } })
    const sent = open({ 'Content-Length': 101 })
    sent.req.flushHeaders()
    const answer = await within(sent.done, 'the answer')
    expect(answer.status).toBe(413)
    expect(answer.headers.connection).toBe('close')
    expect(server.puts).toEqual([])
  })

  it('5: refuses an OGG file with a Content-Length of 32 MiB and 1 byte with 413', async () => {
    server = await startImportServer()
    const sent = open({ 'Content-Type': 'audio/ogg', 'Content-Length': 33_554_433 })
    sent.req.flushHeaders()
    const answer = await within(sent.done, 'the answer')
    expect(answer.status).toBe(413)
    expect(JSON.parse(answer.body)).toEqual({ error: 'The body has more than 33554432 bytes' })
    expect(server.puts).toEqual([])
  })

  it('8: accepts a chunked body of the limit and refuses the limit and 1 byte, then closes the connection', async () => {
    server = await startImportServer({ limits: { maxBytes: PNG.length } })
    const exact = open()
    exact.req.write(PNG)
    exact.req.end()
    expect((await within(exact.done, 'the exact body')).status).toBe(200)
    expect(server.puts).toHaveLength(1)

    const over = open()
    over.req.write(Buffer.concat([PNG, Buffer.from([0])]))
    const answer = await within(over.done, 'the long body')
    expect(answer.status).toBe(413)
    expect(JSON.parse(answer.body)).toEqual({ error: `The body has more than ${String(PNG.length)} bytes` })
    expect(answer.headers.connection).toBe('close')
    await within(over.closed, 'the connection closes')
    expect(server.puts).toHaveLength(1)
  })
})

describe('the import route: the time of the body', () => {
  it('9: answers 408 for a body that stops, and the slot is free', async () => {
    server = await startImportServer({ limits: { bodyMs: 400, maxActive: 1 } })
    const stopped = open({ 'Content-Length': PNG.length })
    stopped.req.write(PNG.subarray(0, 4))
    await within(server.received(1), 'the first byte')
    const answer = await within(stopped.done, 'the 408')
    expect(answer.status).toBe(408)
    expect(JSON.parse(answer.body)).toEqual({ error: 'The body did not arrive in time' })
    await within(stopped.closed, 'the connection closes')
    expect(server.puts).toEqual([])
    expect((await within(whole().done, 'the next import')).status).toBe(200)
  })
})

describe('the import route: the slots', () => {
  it('7: gives 429 for a third request while two bodies are held, and 200 after one ends', async () => {
    server = await startImportServer({ limits: { maxActive: 2 } })
    const held = [open({ 'Content-Length': PNG.length }), open({ 'Content-Length': PNG.length })]
    for (const sent of held) {
      sent.req.write(PNG.subarray(0, 4))
    }
    await within(server.received(2), 'both bodies')
    expect((await within(whole().done, 'the third')).status).toBe(429)
    held[0]?.req.end(PNG.subarray(4))
    expect((await within(held[0]?.done ?? Promise.reject(new Error('no request')), 'the first answer')).status).toBe(
      200,
    )
    expect((await within(whole().done, 'a new request')).status).toBe(200)
    held[1]?.req.destroy()
  })

  it('7: gives 429 for a third request while two puts are held, also after one client closed', async () => {
    const held = heldPut()
    server = await startImportServer({ put: held.put, limits: { maxActive: 2 } })
    const first = whole()
    const second = whole()
    await held.until(2)
    const third = await within(whole().done, 'the third')
    expect(third.status).toBe(429)
    first.req.destroy()
    await within(server.closed(1), 'the close at the server')
    expect((await within(whole().done, 'after the close')).status).toBe(429)
    held.release()
    expect((await within(second.done, 'the second answer')).status).toBe(200)
    expect(server.puts).toHaveLength(2)
    expect((await within(whole().done, 'a new request')).status).toBe(200)
    expect(server.unhandled).toEqual([])
  })
})

describe('the import route: a client that goes away', () => {
  it('closes in the body: put is not called, nothing is unhandled, the slot is free', async () => {
    server = await startImportServer({ limits: { maxActive: 1 } })
    const gone = open({ 'Content-Length': PNG.length })
    gone.req.write(PNG.subarray(0, 4))
    await within(server.received(1), 'the first byte')
    gone.req.destroy()
    await within(server.closed(1), 'the close at the server')
    // With one slot, the 200 shows that the slot of the closed request is free.
    expect((await within(whole().done, 'the next import')).status).toBe(200)
    expect(server.puts).toHaveLength(1)
    expect(server.unhandled).toEqual([])
  })

  it('closes during put: put is called once, nothing is unhandled, the next import works', async () => {
    const held = heldPut()
    server = await startImportServer({ put: held.put, limits: { maxActive: 1 } })
    const sent = whole()
    await held.until(1)
    sent.req.destroy()
    await within(server.closed(1), 'the close at the server')
    // The slot stays until `put` ends.
    expect((await within(whole().done, 'while put is held')).status).toBe(429)
    held.release()
    await held.ended()
    expect((await within(whole().done, 'the next import')).status).toBe(200)
    expect(server.puts).toHaveLength(2)
    expect(server.unhandled).toEqual([])
  })
})
