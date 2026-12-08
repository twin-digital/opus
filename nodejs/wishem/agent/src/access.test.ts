import { request } from 'node:http'
import { createConnection } from 'node:net'
import { networkInterfaces } from 'node:os'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { portOf, startFixture } from './test-support.js'
import type { Fixture } from './test-support.js'
import type { WishSession } from './tool-server.js'
import { newWishId } from './wish-id.js'

let fixture: Fixture
let session: WishSession

beforeEach(async () => {
  fixture = await startFixture()
  session = fixture.server.openSession(newWishId())
})

afterEach(async () => {
  await fixture.stop()
})

const CALL = {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: { name: 'addEntity', arguments: { target: 'product' } },
}

const PING = { jsonrpc: '2.0', id: 1, method: 'ping' }

interface Reply {
  status: number
  headers: Record<string, string | string[] | undefined>
}

/**
 * Sends a raw request from the test process, with the headers that the test gives and no others of its own.
 */
const send = (headers: Record<string, string>, body: unknown = PING): Promise<Reply> =>
  new Promise((resolve, reject) => {
    const text = JSON.stringify(body)
    const req = request(
      {
        host: '127.0.0.1',
        port: portOf(fixture.server.url),
        path: '/mcp',
        method: 'POST',
        setHost: false,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'Content-Length': String(Buffer.byteLength(text)),
          ...headers,
        },
      },
      (res) => {
        res.resume()
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, headers: res.headers })
        })
      },
    )
    req.on('error', reject)
    req.end(text)
  })

const authorized = (extra: Record<string, string> = {}) => ({
  Host: `127.0.0.1:${portOf(fixture.server.url)}`,
  Authorization: `Bearer ${session.token}`,
  ...extra,
})

const recordLength = () => fixture.hub.record().length

describe('the token check', () => {
  it('answers 401 with WWW-Authenticate: Bearer for no Authorization header, and sends no input', async () => {
    const before = recordLength()
    const reply = await send({ Host: `127.0.0.1:${portOf(fixture.server.url)}` }, CALL)
    expect(reply.status).toBe(401)
    expect(reply.headers['www-authenticate']).toBe('Bearer')
    expect(recordLength()).toBe(before)
  })

  it('answers 401 for a token that is not correct', async () => {
    const wrong = await send(authorized({ Authorization: `Bearer ${'A'.repeat(43)}` }), CALL)
    expect(wrong.status).toBe(401)
    expect(wrong.headers['www-authenticate']).toBe('Bearer')
    const scheme = await send(authorized({ Authorization: `Basic ${session.token}` }), CALL)
    expect(scheme.status).toBe(401)
    const empty = await send(authorized({ Authorization: 'Bearer ' }), CALL)
    expect(empty.status).toBe(401)
  })

  it('answers 401 for the token of a closed session', async () => {
    expect((await send(authorized())).status).toBe(200)
    await session.close()
    expect((await send(authorized())).status).toBe(401)
  })

  it('accepts the token of an open session', async () => {
    expect((await send(authorized())).status).toBe(200)
  })
})

describe('the Origin check', () => {
  it('answers 403 for Origin: http://example.com with a correct token, and sends no input', async () => {
    const before = recordLength()
    const reply = await send(authorized({ Origin: 'http://example.com' }), CALL)
    expect(reply.status).toBe(403)
    expect(recordLength()).toBe(before)
  })

  it('answers 403 for an Origin of the loopback address', async () => {
    const reply = await send(authorized({ Origin: `http://127.0.0.1:${portOf(fixture.server.url)}` }))
    expect(reply.status).toBe(403)
  })

  it('answers 403 before 401 for a request with an Origin and no token', async () => {
    const reply = await send({ Host: `127.0.0.1:${portOf(fixture.server.url)}`, Origin: 'http://example.com' })
    expect(reply.status).toBe(403)
  })
})

describe('the scheme of Authorization', () => {
  it.each(['bearer', 'BEARER'])('accepts the scheme %s with a correct token', async (scheme) => {
    const reply = await send(authorized({ Authorization: `${scheme} ${session.token}` }))
    expect(reply.status).toBe(200)
  })
})

describe('the Host check', () => {
  it('answers 403 for Host: example.com:<port> with a correct token, and sends no input', async () => {
    const before = recordLength()
    const reply = await send(authorized({ Host: `example.com:${portOf(fixture.server.url)}` }), CALL)
    expect(reply.status).toBe(403)
    expect(recordLength()).toBe(before)
  })

  it.each([
    'evil.com@127.0.0.1:PORT',
    '127.0.0.1:1',
    'localhost:1',
    '127.0.0.1',
    'localhost',
    '127.0.0.1:PORT.evil.com',
  ])('answers 403 for Host: %s with a correct token, and sends no input', async (host) => {
    const before = recordLength()
    const reply = await send(authorized({ Host: host.replace('PORT', String(portOf(fixture.server.url))) }), CALL)
    expect(reply.status).toBe(403)
    expect(recordLength()).toBe(before)
  })

  it('answers 403 for Host: evil.com@127.0.0.1:<port> with no token', async () => {
    const reply = await send({ Host: `evil.com@127.0.0.1:${portOf(fixture.server.url)}` }, CALL)
    expect(reply.status).toBe(403)
  })

  it.each(['127.0.0.1', 'localhost'])('accepts Host: %s:<port> with a correct token', async (name) => {
    const reply = await send(authorized({ Host: `${name}:${portOf(fixture.server.url)}` }))
    expect(reply.status).toBe(200)
  })
})

describe('the network', () => {
  it('refuses a connection to a non-loopback IPv4 address of the computer', async (context) => {
    const address = Object.values(networkInterfaces())
      .flat()
      .find((entry) => entry?.family === 'IPv4' && !entry.internal)?.address
    if (address === undefined) {
      context.skip('The computer has no IPv4 address that is not a loopback address.')
      return
    }
    const outcome = await new Promise<'connected' | 'refused'>((resolve) => {
      const socket = createConnection({ host: address, port: portOf(fixture.server.url) })
      socket.once('connect', () => {
        socket.destroy()
        resolve('connected')
      })
      socket.once('error', () => {
        socket.destroy()
        resolve('refused')
      })
    })
    expect(outcome).toBe('refused')
  })
})
