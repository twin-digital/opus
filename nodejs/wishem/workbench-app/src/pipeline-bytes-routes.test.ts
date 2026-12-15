// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'

import type { StoredBytes } from '@thrashplay/wishem-host-nodejs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createPipelineBytesRoutes, PIPELINE_BYTES_PATH } from '../scripts/pipeline-bytes-routes.ts'

const HASH = `sha256-${'a'.repeat(64)}`
const OTHER = `sha256-${'b'.repeat(64)}`
const DATA = new Uint8Array([1, 2, 3])
const FOREIGN = 'The request is not from the page of the workbench.'
const WAIT = 5000

let server: http.Server
let port: number
let puts: Uint8Array[]
let productPuts: { data: Uint8Array; mediaType: string | undefined }[]
let ensured: string[]
let productEnsured: string[]
let product: Pick<StoredBytes, 'read' | 'put' | 'ensure'> | undefined
let held: Map<string, Uint8Array>
let refusePut: boolean

const origin = () => `http://127.0.0.1:${String(port)}`

beforeEach(async () => {
  puts = []
  productPuts = []
  ensured = []
  productEnsured = []
  held = new Map([[OTHER, DATA]])
  refusePut = false
  product = {
    ensure: (hash) => {
      productEnsured.push(hash)
      return Promise.resolve(hash === HASH ? { size: 3, mediaType: 'image/png' } : undefined)
    },
    read: (hash) => Promise.resolve(hash === HASH ? DATA : undefined),
    put: (data, options) => {
      productPuts.push({ data, mediaType: options?.mediaType })
      return Promise.resolve({ ok: true, hash: OTHER, entry: { size: data.length, mediaType: 'image/png' } })
    },
  }
  const workbench: Pick<StoredBytes, 'put' | 'read' | 'ensure'> = {
    read: (hash) => Promise.resolve(held.get(hash)),
    ensure: (hash) => {
      ensured.push(hash)
      return Promise.resolve(held.has(hash) ? { size: 3, mediaType: 'image/webp' } : undefined)
    },
    put: (data) => {
      if (refusePut) {
        return Promise.resolve({ ok: false, reason: 'not-running', problems: [{ message: 'No store.' }] })
      }
      puts.push(data)
      return Promise.resolve({ ok: true, hash: HASH, entry: { size: data.length, mediaType: 'image/png' } })
    },
  }
  const handle = createPipelineBytesRoutes({ pageOrigin: origin, product: () => product, workbench: () => workbench })
  server = http.createServer((request, response) => {
    handle(request, response).then(
      (handled) => {
        if (!handled) {
          response.writeHead(404).end('other')
        }
      },
      () => {
        response.writeHead(599).end()
      },
    )
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  port = (server.address() as AddressInfo).port
})

afterEach(async () => {
  server.closeAllConnections()
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve()
    })
  })
})

interface Answer {
  status: number
  headers: http.IncomingHttpHeaders
  text: string
}

/**
 * One request with a connection of its own. The headers `Host` and `Origin` are those of the page by default.
 */
const request = (
  path: string,
  { method = 'POST', headers = {} }: { method?: string; headers?: Record<string, string | undefined> } = {},
): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const given: Record<string, string | undefined> = { Origin: origin(), ...headers }
    const sent = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        agent: false,
        signal: AbortSignal.timeout(WAIT),
        headers: Object.fromEntries(Object.entries(given).filter((entry) => entry[1] !== undefined)) as Record<
          string,
          string
        >,
      },
      (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          })
        })
        response.on('error', reject)
      },
    )
    sent.on('error', reject)
    sent.end()
  })

const copy = (hash: string, options?: Parameters<typeof request>[1]) =>
  request(`${PIPELINE_BYTES_PATH}?hash=${hash}`, options)

const query = (hash: string, extra: string, options?: Parameters<typeof request>[1]) =>
  request(`${PIPELINE_BYTES_PATH}?hash=${hash}&${extra}`, options)

describe('the queries ensure and to of the route', () => {
  it('ensure=1 adds the entry of the hidden store and answers 200 with the hash', async () => {
    const answer = await query(OTHER, 'ensure=1')

    expect(answer.status).toBe(200)
    expect(JSON.parse(answer.text)).toEqual({ hash: OTHER })
    expect(ensured).toEqual([OTHER])
    expect(puts).toEqual([])
  })

  it('ensure=1 ensures the hash in the product storage too, and answers 200 when only it has the bytes', async () => {
    const answer = await query(HASH, 'ensure=1')

    expect(answer.status).toBe(200)
    expect([ensured, productEnsured]).toEqual([[HASH], [HASH]])
  })

  it('ensure=1 answers 404 for a hash that no hidden store has', async () => {
    const answer = await query(`sha256-${'c'.repeat(64)}`, 'ensure=1')

    expect([answer.status, answer.headers['cache-control']]).toEqual([404, 'no-store'])
  })

  it('to=product puts the workbench bytes into the product storage with their media type', async () => {
    const answer = await query(OTHER, 'to=product')

    expect(answer.status).toBe(200)
    expect(JSON.parse(answer.text)).toEqual({ hash: OTHER })
    expect(productPuts).toEqual([{ data: DATA, mediaType: 'image/webp' }])
  })

  it('to=product answers 404 for a hash that the workbench does not have, and 404 with no product storage', async () => {
    expect((await query(HASH, 'to=product')).status).toBe(404)
    product = undefined
    expect((await query(OTHER, 'to=product')).status).toBe(404)
    expect(productPuts).toEqual([])
  })

  it('answers 400 for another value of to', async () => {
    expect((await query(OTHER, 'to=elsewhere')).status).toBe(400)
  })

  it('refuses a foreign origin for ensure and to', async () => {
    const headers = { Origin: 'http://evil.example' }
    expect((await query(OTHER, 'ensure=1', { headers })).status).toBe(403)
    expect((await query(OTHER, 'to=product', { headers })).status).toBe(403)
    expect([ensured, productPuts]).toEqual([[], []])
  })
})

describe('the route that copies bytes for the page', () => {
  it('puts the bytes of the product into the workbench storage, and answers 200 with the hash', async () => {
    const answer = await copy(HASH)

    expect(answer.status).toBe(200)
    expect(JSON.parse(answer.text)).toEqual({ hash: HASH })
    expect(answer.headers['cache-control']).toBe('no-store')
    expect(puts).toEqual([DATA])
  })

  it('answers 404 for a hash that the product does not have', async () => {
    const answer = await copy(OTHER)

    expect([answer.status, answer.headers['cache-control']]).toEqual([404, 'no-store'])
    expect(puts).toEqual([])
  })

  it('answers 404 with no product storage', async () => {
    product = undefined

    expect((await copy(HASH)).status).toBe(404)
  })

  it.each(['', 'sha256-12', 'other'])('answers 400 for the hash "%s"', async (hash) => {
    const answer = await copy(hash)

    expect([answer.status, answer.headers['cache-control']]).toEqual([400, 'no-store'])
    expect(puts).toEqual([])
  })

  it.each([
    ['a foreign origin', { Origin: 'http://evil.example' }],
    ['no origin', { Origin: undefined }],
    ['a foreign host', { Host: 'evil.example' }],
  ])('answers 403 for %s, and writes no bytes', async (_, headers) => {
    const answer = await copy(HASH, { headers })

    expect([answer.status, answer.headers['cache-control']]).toEqual([403, 'no-store'])
    expect(JSON.parse(answer.text)).toEqual({ error: FOREIGN })
    expect(puts).toEqual([])
  })

  it.each(['GET', 'PUT', 'DELETE'])('answers 405 for %s', async (method) => {
    const answer = await copy(HASH, { method })

    expect([answer.status, answer.headers['cache-control'], answer.headers.allow]).toEqual([405, 'no-store', 'POST'])
    expect(puts).toEqual([])
  })

  it('answers 500 when the workbench storage refuses the bytes', async () => {
    refusePut = true

    const answer = await copy(HASH)

    expect(answer.status).toBe(500)
    expect(JSON.parse(answer.text)).toEqual({ error: 'No store.' })
  })

  it('leaves a different path to the next handler', async () => {
    expect((await request(`${PIPELINE_BYTES_PATH}-other?hash=${HASH}`)).text).toBe('other')
  })
})
