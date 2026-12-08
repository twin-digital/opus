import { createServer, request as httpRequest } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ByteIndexPart } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBytesHandler, withBytes } from './bytes-handler.js'
import type { BytesSource } from './bytes-handler.js'
import { respondNotFound } from './link-server.js'
import { RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'

const LIMIT_MS = 5000
const TEST_MS = 30_000
const ZEROS = `sha256-${'0'.repeat(64)}`
const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"
const ONE_YEAR = 'public, max-age=31536000, immutable'

const PNG = { mediaType: 'image/png', size: RING.length, width: 2, height: 2 }
const PNG2 = { mediaType: 'image/png', size: RING2.length, width: 3, height: 1 }

interface FakeSource extends BytesSource {
  reads: string[]
  entryCalls: number
}

/**
 * A source whose `entries` and `read` the test controls. `bytes` maps a hash to its bytes, or `'throw'`.
 */
const source = (entries: () => unknown, bytes: Record<string, Uint8Array | 'throw' | undefined> = {}): FakeSource => {
  const fake: FakeSource = {
    reads: [],
    entryCalls: 0,
    entries: () => {
      fake.entryCalls += 1
      return entries() as ByteIndexPart | undefined
    },
    read: (hash) => {
      fake.reads.push(hash)
      const value = bytes[hash]
      return value === 'throw' ? Promise.reject(new Error('disk')) : Promise.resolve(value)
    },
  }
  return fake
}

interface Reply {
  status: number
  headers: Record<string, string | string[] | undefined>
  body: Buffer
}

/**
 * Gives a promise that rejects at the limit.
 */
const within = <T>(promise: Promise<T>, what: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const signal = AbortSignal.timeout(LIMIT_MS)
    signal.addEventListener('abort', () => {
      reject(new Error(`no ${what}`))
    })
    promise.then(resolve, reject)
  })

const deferred = <T = void>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('the bytes handler', () => {
  let server: Server
  let port: number
  let nextPaths: string[]
  let outcomes: Promise<unknown>[]
  let mount: (handler: (request: IncomingMessage, response: ServerResponse) => unknown) => void

  /**
   * Sends the path as it is, so that the client does not normalize it.
   */
  const send = (rawPath: string, options: { method?: string; headers?: Record<string, string> } = {}): Promise<Reply> =>
    new Promise<Reply>((resolve, reject) => {
      const outgoing = httpRequest(
        {
          host: '127.0.0.1',
          port,
          path: rawPath,
          method: options.method ?? 'GET',
          headers: options.headers,
          agent: false,
          signal: AbortSignal.timeout(LIMIT_MS),
        },
        (incoming) => {
          const chunks: Buffer[] = []
          incoming.on('data', (chunk: Buffer) => chunks.push(chunk))
          incoming.on('end', () => {
            resolve({ status: incoming.statusCode ?? 0, headers: incoming.headers, body: Buffer.concat(chunks) })
          })
          incoming.on('error', reject)
        },
      )
      outgoing.on('error', reject)
      outgoing.end()
    })

  const json = (reply: Reply) => JSON.parse(reply.body.toString('utf8')) as unknown

  /**
   * Starts a server whose handler is `withBytes(sources, next)`. `next` records the path.
   */
  const serve = (sources: readonly BytesSource[]) => {
    mount(
      withBytes(sources, (request, response) => {
        nextPaths.push(request.url ?? '')
        response.writeHead(204)
        response.end()
      }),
    )
  }

  beforeEach(async () => {
    nextPaths = []
    outcomes = []
    let handler: (request: IncomingMessage, response: ServerResponse) => unknown = respondNotFound
    mount = (value) => {
      handler = value
    }
    server = createServer((request, response) => {
      outcomes.push(Promise.resolve(handler(request, response)))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    port = (server.address() as AddressInfo).port
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve()
      })
      server.closeAllConnections()
    })
  })

  describe('a request with bytes', { timeout: TEST_MS }, () => {
    it('sends the bytes with the headers of a cache with no limit', async () => {
      serve([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])

      const reply = await send(`/bytes/${RING_HASH}`)

      expect(reply.status).toBe(200)
      expect(new Uint8Array(reply.body)).toEqual(RING)
      expect(reply.headers['content-type']).toBe('image/png')
      expect(reply.headers['content-length']).toBe('75')
      expect(reply.headers['cache-control']).toBe(ONE_YEAR)
      expect(reply.headers['x-content-type-options']).toBe('nosniff')
      expect(reply.headers['content-security-policy']).toBe(CSP)
      expect(reply.headers['access-control-allow-origin']).toBe('*')
      expect(reply.headers.vary).toBe('Origin')
      expect(reply.headers.etag).toBeUndefined()
      expect(nextPaths).toEqual([])
    })

    it('sends the same status and headers with no body for HEAD', async () => {
      serve([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])

      const reply = await send(`/bytes/${RING_HASH}`, { method: 'HEAD' })

      expect(reply.status).toBe(200)
      expect(reply.headers['content-length']).toBe('75')
      expect(reply.headers['content-type']).toBe('image/png')
      expect(reply.headers['cache-control']).toBe(ONE_YEAR)
      expect(reply.headers.vary).toBe('Origin')
      expect(reply.body.length).toBe(0)
    })

    it('ignores a query', async () => {
      serve([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])

      const reply = await send(`/bytes/${RING_HASH}?x=1&y=/bytes/other`)

      expect(reply.status).toBe(200)
      expect(new Uint8Array(reply.body)).toEqual(RING)
    })

    it('decodes a hash in percent-encoding one time', async () => {
      const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      serve([bytes])

      const encoded = await send(`/bytes/%73ha256-${RING_HASH.slice(7)}`)
      const double = await send(`/bytes/%2573ha256-${RING_HASH.slice(7)}`)

      expect(encoded.status).toBe(200)
      expect(new Uint8Array(encoded.body)).toEqual(RING)
      expect(double.status).toBe(404)
      expect(bytes.reads).toEqual([RING_HASH])
    })

    it('accepts a local Origin and no Origin', async () => {
      serve([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])

      const local = await send(`/bytes/${RING_HASH}`, { headers: { Origin: 'http://localhost:5173' } })

      expect(local.status).toBe(200)
      expect(new Uint8Array(local.body)).toEqual(RING)
    })
  })

  describe('a request with no bytes', { timeout: TEST_MS }, () => {
    it('answers 404 for a hash with no entry', async () => {
      const bytes = source(() => ({}), {})
      serve([bytes])

      const reply = await send(`/bytes/${ZEROS}`)

      expect(reply.status).toBe(404)
      expect(reply.headers['content-type']).toBe('application/json')
      expect(reply.headers['cache-control']).toBe('no-store')
      expect(reply.headers.vary).toBe('Origin')
      expect(reply.headers['access-control-allow-origin']).toBeUndefined()
      expect(json(reply)).toEqual({ error: 'No bytes for this hash' })
      expect(bytes.reads).toEqual([])
    })

    it('answers 404 for an entry with no bytes, and for bytes with no entry', async () => {
      const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING2_HASH]: RING2 })
      serve([bytes])

      const noBytes = await send(`/bytes/${RING_HASH}`)
      const noEntry = await send(`/bytes/${RING2_HASH}`)

      expect(noBytes.status).toBe(404)
      expect(noEntry.status).toBe(404)
      expect(bytes.reads).toEqual([RING_HASH])
    })

    it.each([
      '/bytes/..%2f..%2fstate.json',
      '/bytes/%zz',
      '/bytes/',
      '/bytes/../x',
      '/bytes/sha256-',
      `/bytes/${RING_HASH}/`,
    ])('answers 404 and reads no source for %s', async (rawPath) => {
      const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      serve([bytes])

      const reply = await send(rawPath)

      expect(reply.status).toBe(404)
      expect(json(reply)).toEqual({ error: 'No bytes for this hash' })
      expect(bytes.reads).toEqual([])
      expect(bytes.entryCalls).toBe(0)
      expect(nextPaths).toEqual([])
    })

    it.each(['/bytes/constructor', '/bytes/__proto__', '/bytes/toString'])(
      'answers 404 for the key %s of Object.prototype',
      async (rawPath) => {
        const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
        serve([bytes])

        const reply = await send(rawPath)

        expect(reply.status).toBe(404)
        expect(bytes.reads).toEqual([])
        expect(bytes.entryCalls).toBe(0)
      },
    )

    it('answers 405 with Allow for a method that is not GET or HEAD', async () => {
      const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      serve([bytes])

      const reply = await send(`/bytes/${RING_HASH}`, { method: 'POST' })
      const noHash = await send('/bytes/zz', { method: 'DELETE', headers: { Origin: 'https://example.com' } })

      expect(reply.status).toBe(405)
      expect(reply.headers.allow).toBe('GET, HEAD')
      expect(reply.headers['cache-control']).toBe('no-store')
      expect(reply.headers.vary).toBe('Origin')
      expect(json(reply)).toEqual({ error: 'Use GET or HEAD' })
      expect(noHash.status).toBe(405)
      expect(bytes.reads).toEqual([])
    })

    it.each(['https://example.com', 'null'])('answers 403 with no bytes for Origin %s', async (origin) => {
      const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      serve([bytes])

      const reply = await send(`/bytes/${RING_HASH}`, { headers: { Origin: origin } })
      const noHash = await send('/bytes/zz', { headers: { Origin: origin } })

      expect(reply.status).toBe(403)
      expect(reply.headers['cache-control']).toBe('no-store')
      expect(reply.headers.vary).toBe('Origin')
      expect(reply.headers['access-control-allow-origin']).toBeUndefined()
      expect(json(reply)).toEqual({ error: 'This origin is not allowed' })
      expect(reply.body.includes(RING)).toBe(false)
      expect(noHash.status).toBe(403)
      expect(bytes.reads).toEqual([])
    })

    it('answers 503 when the only source with an entry cannot read', async () => {
      serve([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: 'throw' })])

      const reply = await send(`/bytes/${RING_HASH}`)

      expect(reply.status).toBe(503)
      expect(reply.headers['cache-control']).toBe('no-store')
      expect(reply.headers.vary).toBe('Origin')
      expect(json(reply)).toEqual({ error: 'The bytes cannot be read now' })
    })

    it('sends no body and the same status for HEAD with each status', async () => {
      serve([source(() => ({ [RING_HASH]: PNG, [RING2_HASH]: PNG2 }), { [RING_HASH]: RING, [RING2_HASH]: 'throw' })])

      const missing = await send(`/bytes/${ZEROS}`, { method: 'HEAD' })
      const origin = await send(`/bytes/${RING_HASH}`, { method: 'HEAD', headers: { Origin: 'https://example.com' } })
      const method = await send(`/bytes/${RING_HASH}`, { method: 'POST' })
      const failed = await send(`/bytes/${RING2_HASH}`, { method: 'HEAD' })

      expect([missing.status, origin.status, method.status, failed.status]).toEqual([404, 403, 405, 503])
      for (const reply of [missing, origin, method, failed]) {
        if (reply !== method) {
          expect(reply.body.length).toBe(0)
        }
        expect(reply.headers['cache-control']).toBe('no-store')
        expect(reply.headers.vary).toBe('Origin')
      }
      expect(method.headers.allow).toBe('GET, HEAD')
    })
  })

  describe('a path of the other handler', { timeout: TEST_MS }, () => {
    it.each(['/bytes', '/x/bytes/' + RING_HASH, '/bytesx/' + RING_HASH, '/snapshot', '/'])(
      'gives %s to next, and the bytes handler does nothing',
      async (rawPath) => {
        const bytes = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
        serve([bytes])

        const reply = await send(rawPath, { method: 'POST', headers: { Origin: 'https://example.com' } })

        expect(reply.status).toBe(204)
        expect(nextPaths).toEqual([rawPath])
        expect(bytes.entryCalls).toBe(0)
      },
    )

    it('waits for next before it gives its own result', async () => {
      const steps: string[] = []
      const handler = withBytes([source(() => ({}))], async (_request, response) => {
        // eslint-disable-next-line wishem/no-fixed-wait -- a slow fake: the test needs a result that settles late
        await new Promise<void>((resolve) => setTimeout(resolve, 20))
        steps.push('next')
        response.writeHead(204)
        response.end()
      })
      mount(async (request, response) => {
        await handler(request, response)
        steps.push('handler')
      })

      const reply = await send('/snapshot')
      await within(Promise.all(outcomes), 'end of the handler')

      expect(reply.status).toBe(204)
      expect(steps).toEqual(['next', 'handler'])
    })

    it('answers status 404 when withBytes has no next', async () => {
      mount(withBytes([source(() => ({}))]))

      const reply = await send('/snapshot')

      expect(reply.status).toBe(404)
      expect((json(reply) as { error: string }).error).toEqual(expect.any(String))
    })

    it('gives false from createBytesHandler for a path that is not a request for bytes', async () => {
      const handler = createBytesHandler([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])
      const results: boolean[] = []
      mount(async (request, response) => {
        const result = await handler(request, response)
        results.push(result)
        if (!result) {
          response.writeHead(204)
          response.end()
        }
      })

      const other = await send('/bytes')
      const own = await send(`/bytes/${RING_HASH}`)

      expect(other.status).toBe(204)
      expect(own.status).toBe(200)
      expect(results).toEqual([false, true])
    })

    it('uses the path of its third parameter instead of the URL of the request', async () => {
      const handler = createBytesHandler([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])
      mount(async (request, response) => {
        expect(await handler(request, response, `/bytes/${RING_HASH}`)).toBe(true)
      })

      const reply = await send('/somewhere/else')

      expect(reply.status).toBe(200)
      expect(new Uint8Array(reply.body)).toEqual(RING)
    })
  })

  describe('two sources', { timeout: TEST_MS }, () => {
    it('uses the first source with an entry and bytes, and its media type', async () => {
      const first = source(() => ({ [RING_HASH]: { mediaType: 'image/png', size: 75 } }), { [RING_HASH]: RING })
      const second = source(() => ({ [RING_HASH]: { mediaType: 'image/gif', size: 70 } }), { [RING_HASH]: RING2 })
      serve([first, second])

      const reply = await send(`/bytes/${RING_HASH}`)

      expect(reply.headers['content-type']).toBe('image/png')
      expect(reply.headers['content-length']).toBe('75')
      expect(new Uint8Array(reply.body)).toEqual(RING)
      expect(second.reads).toEqual([])
    })

    it('does not read the second source when the answer of the first source cannot be written', async () => {
      const first = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      const second = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      const handler = createBytesHandler([first, second])
      let failure: unknown
      mount(async (request, response) => {
        response.writeHead = () => {
          throw new Error('closed')
        }
        failure = await handler(request, response).catch((error: unknown) => error)
        response.destroy()
      })

      await send(`/bytes/${RING_HASH}`).catch(() => undefined)

      expect(failure).toBeInstanceOf(Error)
      expect(second.reads).toEqual([])
    })

    it('uses the second source when only it has an entry', async () => {
      const first = source(() => ({}))
      const second = source(() => ({ [RING2_HASH]: PNG2 }), { [RING2_HASH]: RING2 })
      serve([first, second])

      const reply = await send(`/bytes/${RING2_HASH}?x=1`)

      expect(reply.status).toBe(200)
      expect(new Uint8Array(reply.body)).toEqual(RING2)
      expect(first.reads).toEqual([])
    })

    it('uses the media type of the source that gave the bytes when the first source has no bytes', async () => {
      const first = source(() => ({ [RING_HASH]: { mediaType: 'image/png', size: 75 } }), {})
      const second = source(() => ({ [RING_HASH]: { mediaType: 'image/gif', size: 75 } }), { [RING_HASH]: RING })
      serve([first, second])

      const reply = await send(`/bytes/${RING_HASH}`)

      expect(reply.status).toBe(200)
      expect(reply.headers['content-type']).toBe('image/gif')
      expect(new Uint8Array(reply.body)).toEqual(RING)
      expect(first.reads).toEqual([RING_HASH])
    })

    it('skips a first source whose entries throw, and uses the bytes of the second source', async () => {
      const first = source(() => {
        throw new Error('index')
      })
      const second = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      serve([first, second])

      const reply = await send(`/bytes/${RING_HASH}`)

      expect(reply.status).toBe(200)
      expect(new Uint8Array(reply.body)).toEqual(RING)
    })

    it('answers 503 when the entries of a source throw and the second source has no bytes', async () => {
      const first = source(() => {
        throw new Error('index')
      })
      const second = source(() => ({ [RING_HASH]: PNG }), {})
      serve([first, second])

      const withEntry = await send(`/bytes/${RING_HASH}`)
      const noEntry = await send(`/bytes/${RING2_HASH}`)

      expect(withEntry.status).toBe(503)
      expect(noEntry.status).toBe(503)
      expect(withEntry.headers['cache-control']).toBe('no-store')
    })

    it('uses the second source when the read of the first source rejects, and 503 when the second has none', async () => {
      const first = source(() => ({ [RING_HASH]: PNG, [RING2_HASH]: PNG2 }), {
        [RING_HASH]: 'throw',
        [RING2_HASH]: 'throw',
      })
      const second = source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })
      serve([first, second])

      const found = await send(`/bytes/${RING_HASH}`)
      const failed = await send(`/bytes/${RING2_HASH}`)

      expect(found.status).toBe(200)
      expect(new Uint8Array(found.body)).toEqual(RING)
      expect(failed.status).toBe(503)
    })
  })

  describe('the entries of a source that is not trusted', { timeout: TEST_MS }, () => {
    it.each([
      ['null', () => null],
      ['a text', () => 'text'],
      ['undefined', () => undefined],
      ['an array', () => []],
      ['a null value', () => ({ [RING_HASH]: null })],
      ['a text value', () => ({ [RING_HASH]: 'image/png' })],
      ['an array value', () => ({ [RING_HASH]: [] })],
      ['a media type that is a number', () => ({ [RING_HASH]: { mediaType: 5 } })],
      ['a media type with no value', () => ({ [RING_HASH]: { size: 75 } })],
      ['a media type with a line break', () => ({ [RING_HASH]: { mediaType: 'image/png\r\nx: y' } })],
      ['a media type that is not normal', () => ({ [RING_HASH]: { mediaType: 'IMAGE/PNG' } })],
      ['a key of the prototype only', () => Object.create({ [RING_HASH]: PNG }) as unknown],
    ])('answers 404 with no read for %s, and the next request is correct', async (_name, entries) => {
      let current: () => unknown = entries
      const bytes = source(() => current(), { [RING_HASH]: RING, [RING2_HASH]: RING2 })
      serve([bytes])

      const bad = await send(`/bytes/${RING_HASH}`)
      current = () => ({ [RING2_HASH]: PNG2 })
      const good = await send(`/bytes/${RING2_HASH}`)

      expect(bad.status).toBe(404)
      expect(bad.headers['cache-control']).toBe('no-store')
      expect(bytes.reads).toEqual([RING2_HASH])
      expect(good.status).toBe(200)
      expect(new Uint8Array(good.body)).toEqual(RING2)
    })
  })

  describe('a client that closes the connection during a read', { timeout: TEST_MS }, () => {
    it.each([
      ['bytes', () => Promise.resolve(RING)],
      ['no bytes', () => Promise.resolve(undefined)],
      ['a read that fails', () => Promise.reject(new Error('disk'))],
    ])('does not answer a closed response for %s', async (_name, result) => {
      const called = deferred()
      const release = deferred()
      const closed = deferred()
      const slow: BytesSource = {
        entries: () => ({ [RING_HASH]: PNG }),
        read: async () => {
          called.resolve()
          await release.promise
          return result()
        },
      }
      const heads: number[] = []
      const handler = createBytesHandler([slow])
      mount((request, response) => {
        const writeHead = response.writeHead.bind(response)
        response.writeHead = (status: number) => {
          heads.push(status)
          return writeHead(status)
        }
        response.once('close', () => {
          closed.resolve()
        })
        outcomes.push(handler(request, response))
      })
      const outgoing = httpRequest({
        host: '127.0.0.1',
        port,
        path: `/bytes/${RING_HASH}`,
        agent: false,
        signal: AbortSignal.timeout(LIMIT_MS),
      })
      outgoing.on('error', () => undefined)
      outgoing.end()

      await within(called.promise, 'call of read')
      outgoing.destroy()
      await within(closed.promise, 'close of the response')
      release.resolve()
      const answer = await within(outcomes[0], 'end of the handler')

      expect(answer).toBe(true)
      expect(heads).toEqual([])
    })

    it('gives true, and the next request gets 200', async () => {
      const called = deferred()
      const release = deferred<Uint8Array>()
      const slow: BytesSource = {
        entries: () => ({ [RING_HASH]: PNG }),
        read: () => {
          called.resolve()
          return release.promise
        },
      }
      const closed = deferred()
      const handler = createBytesHandler([slow])
      mount((request, response) => {
        response.once('close', () => {
          closed.resolve()
        })
        outcomes.push(handler(request, response))
      })
      const outgoing = httpRequest({
        host: '127.0.0.1',
        port,
        path: `/bytes/${RING_HASH}`,
        agent: false,
        signal: AbortSignal.timeout(LIMIT_MS),
      })
      outgoing.on('error', () => undefined)
      outgoing.end()

      await within(called.promise, 'call of read')
      outgoing.destroy()
      await within(closed.promise, 'close of the response')
      release.resolve(RING)
      const result = await within(outcomes[0], 'end of the handler')

      expect(result).toBe(true)

      serve([source(() => ({ [RING_HASH]: PNG }), { [RING_HASH]: RING })])
      const next = await send(`/bytes/${RING_HASH}`)
      expect(next.status).toBe(200)
      expect(new Uint8Array(next.body)).toEqual(RING)
    })
  })
})
