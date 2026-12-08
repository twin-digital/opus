// @vitest-environment node
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startLinkPage } from './link-page.js'
import type { LinkPageStart } from './link-page.js'

const HASH = `sha256-${'a'.repeat(64)}`
const OTHER = `sha256-${'b'.repeat(64)}`
const BYTES = Buffer.from('bytes of the construct')
const LONG_CACHE = 'public, max-age=31536000, immutable'
const WAIT_MS = 10000
/**
 * Above the sum of the waits of the longest test (4 fetches, 40 s).
 */
const TEST_MS = 60000
vi.setConfig({ testTimeout: TEST_MS })

/**
 * Stands for the bytes handler of a construct on the hub port: the statuses and headers of its responses.
 */
const bytesServer = () =>
  createServer((request, response) => {
    const found = request.url === `/bytes/${HASH}`
    const headers =
      found ?
        {
          'Content-Type': 'image/png',
          'Content-Length': String(BYTES.length),
          'Cache-Control': LONG_CACHE,
          'X-Content-Type-Options': 'nosniff',
          'Access-Control-Allow-Origin': '*',
          Vary: 'Origin',
        }
      : { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' }
    response.writeHead(found ? 200 : 404, headers)
    response.end(
      request.method === 'HEAD' ? undefined
      : found ? BYTES
      : '{"error":"No bytes for this hash"}',
    )
  })

const listen = (server: Server) =>
  new Promise<number>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolve((server.address() as AddressInfo).port)
    })
  })

const shut = (server: Server) =>
  new Promise<void>((resolve) => {
    server.closeAllConnections()
    server.close(() => {
      resolve()
    })
  })

describe('the bytes at the page server', () => {
  let root: string
  let upstream: Server | undefined
  let page: LinkPageStart | undefined
  let lines: string[]

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'wishem-link-page-bytes-'))
    await writeFile(path.join(root, 'index.html'), '<!doctype html><title>page</title><p>the page</p>')
    await writeFile(path.join(root, 'file.txt'), 'a file of the page')
    lines = []
  })

  afterEach(async () => {
    await page?.close()
    page = undefined
    if (upstream?.listening === true) {
      await shut(upstream)
    }
    upstream = undefined
    await rm(root, { recursive: true, force: true })
  })

  const startPage = async (hubPort: number) => {
    page = await startLinkPage(
      { root, label: 'Test', defaultPort: 0 },
      {
        port: 0,
        hubPort,
        log: (line) => {
          lines.push(line)
        },
      },
    )
    lines.length = 0
    return page.pageUrl
  }

  const startBoth = async () => {
    upstream = bytesServer()
    return startPage(await listen(upstream))
  }

  const get = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(WAIT_MS) })

  it('passes the status, headers, and body of a hash of the construct', async () => {
    const base = await startBoth()

    const response = await get(`${base}bytes/${HASH}`)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe(LONG_CACHE)
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('vary')).toBe('Origin')
    expect(Buffer.from(await response.arrayBuffer())).toEqual(BYTES)
  })

  it('passes the status and headers of an unknown hash', async () => {
    const base = await startBoth()

    const response = await get(`${base}bytes/${OTHER}`)

    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ error: 'No bytes for this hash' })
  })

  it('passes a HEAD request with the headers and no body', async () => {
    const base = await startBoth()

    const response = await get(`${base}bytes/${HASH}`, { method: 'HEAD' })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe(String(BYTES.length))
    expect(response.headers.get('cache-control')).toBe(LONG_CACHE)
    expect((await response.arrayBuffer()).byteLength).toBe(0)
  })

  it('gives 502 and at most one line after the construct closes, and still gives the page', async () => {
    const base = await startBoth()
    expect((await get(`${base}bytes/${HASH}`)).status).toBe(200)
    await shut(upstream as Server)

    const first = await get(`${base}bytes/${HASH}`)
    const second = await get(`${base}bytes/${HASH}`)

    expect([first.status, second.status]).toEqual([502, 502])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^wishem: no construct at ws:\/\/127\.0\.0\.1:\d+\/link; the page connects again$/)
    const index = await get(base)
    expect(index.status).toBe(200)
    expect(await index.text()).toContain('the page')
  })

  it('gives 502 for a start with no construct', async () => {
    upstream = createServer()
    const port = await listen(upstream)
    await shut(upstream)
    const base = await startPage(port)

    const response = await get(`${base}bytes/${HASH}`)

    expect(response.status).toBe(502)
    expect(lines).toHaveLength(1)
    expect((await get(base)).status).toBe(200)
  })

  it('gives a file of the page as before', async () => {
    const base = await startBoth()

    const response = await get(`${base}file.txt`)

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('a file of the page')
  })

  it('does not pass a path that only has bytes in its name', async () => {
    const base = await startBoth()

    const response = await get(`${base}file.txt?x=/bytes/${HASH}`)

    expect(response.headers.get('cache-control')).not.toBe(LONG_CACHE)
    expect(await response.text()).toBe('a file of the page')
  })
})
