// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'

import type { PictureVersion, StoredBytes } from '@thrashplay/wishem-host-nodejs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PICTURE_VERSIONS_PATH, pictureVersionsPlugin } from '../scripts/picture-versions-routes.ts'

// Each wait has its own limit below the limit of a test and of a hook.
const WAIT_MS = 5000
const TEST_MS = 20_000

const FOREIGN = 'The request is not from the page of the workbench.'
const H1 = `sha256-${'1'.repeat(64)}`
const H2 = `sha256-${'2'.repeat(64)}`

const HERO: PictureVersion[] = [
  {
    hash: H2,
    at: '2026-12-13T14:02:11.000Z',
    current: true,
    entry: { mediaType: 'image/png', size: 812, width: 32, height: 32 },
  },
  { hash: H1, at: '2026-12-13T13:47:55.000Z', current: false, missing: true },
]

interface Answer {
  status: number
  headers: http.IncomingHttpHeaders
  text: string
  json: unknown
}

const fakeBytes = (versions: PictureVersion[]) => {
  const unused = () => Promise.reject(new Error('the route does not use this'))
  return {
    put: unused,
    read: unused,
    fileOf: () => undefined,
    versions: vi.fn<StoredBytes['versions']>(() => Promise.resolve(versions)),
  } satisfies StoredBytes
}

let product: ReturnType<typeof fakeBytes> | undefined
let workbench: ReturnType<typeof fakeBytes>
let server: http.Server
let port: number

const origin = () => `http://127.0.0.1:${String(port)}`

const within = (what: string, start: (done: () => void) => void) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} after ${String(WAIT_MS)} ms`))
    }, WAIT_MS)
    start(() => {
      clearTimeout(timer)
      resolve()
    })
  })

type Middleware = (request: http.IncomingMessage, response: http.ServerResponse, next: () => void) => void

beforeEach(async () => {
  product = fakeBytes(HERO)
  workbench = fakeBytes([])
  const plugin = pictureVersionsPlugin((store) => (store === 'product' ? product : workbench), { pageOrigin: origin })
  let middleware: Middleware | undefined
  const configure = plugin.configureServer as (vite: { middlewares: { use: (handler: Middleware) => void } }) => void
  configure({
    middlewares: {
      use: (handler) => {
        middleware = handler
      },
    },
  })
  server = http.createServer((request, response) => {
    middleware?.(request, response, () => {
      response.writeHead(404).end('other')
    })
  })
  await within('listen', (done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as AddressInfo).port
}, TEST_MS)

afterEach(async () => {
  server.closeAllConnections()
  await within('close', (done) => server.close(done))
}, TEST_MS)

const send = (
  url: string,
  options: { method?: string; origin?: string; headers?: Record<string, string> } = {},
): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const headers = {
      Host: `127.0.0.1:${String(port)}`,
      ...(options.origin === undefined ? {} : { Origin: options.origin }),
      ...options.headers,
    }
    const request = http.request(
      {
        host: '127.0.0.1',
        port,
        method: options.method ?? 'GET',
        path: url,
        headers,
        signal: AbortSignal.timeout(WAIT_MS),
      },
      (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('error', reject)
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json: unknown
          try {
            json = JSON.parse(text)
          } catch {
            json = undefined
          }
          resolve({ status: response.statusCode ?? 0, headers: response.headers, text, json })
        })
      },
    )
    request.on('error', reject)
    request.end()
  })

const query = (values: Record<string, string>) => `${PICTURE_VERSIONS_PATH}?${new URLSearchParams(values).toString()}`

const HERO_ARGUMENTS = { store: 'product', asset: 'a_1', component: 'c_1', field: 'fld_image' }

const expectAnswer = (answer: Answer, status: number, json: unknown) => {
  expect(answer.status).toBe(status)
  expect(answer.json).toEqual(json)
  expect(answer.headers['cache-control']).toBe('no-store')
  expect(answer.headers['content-type']).toBe('application/json')
}

describe('GET /@wishem/picture-versions', { timeout: TEST_MS }, () => {
  it('gives the versions of the value of the product', async () => {
    const answer = await send(query(HERO_ARGUMENTS), { origin: origin() })
    expectAnswer(answer, 200, { versions: HERO })
    expect(product?.versions.mock.calls).toEqual([['a_1', 'c_1', 'fld_image']])
    expect(workbench.versions).not.toHaveBeenCalled()
  })

  it('reads the store of the workbench for store=store, with no Origin', async () => {
    const answer = await send(query({ ...HERO_ARGUMENTS, store: 'store' }))
    expectAnswer(answer, 200, { versions: [] })
    expect(workbench.versions.mock.calls).toEqual([['a_1', 'c_1', 'fld_image']])
    expect(product?.versions).not.toHaveBeenCalled()
  })

  it.each(['store', 'asset', 'component', 'field'] as const)('gives 400 that names a missing %s', async (name) => {
    const values = Object.fromEntries(Object.entries(HERO_ARGUMENTS).filter(([key]) => key !== name))
    const answer = await send(query(values))
    expectAnswer(answer, 400, { error: `The argument ${name} is missing.` })
    expect(product?.versions).not.toHaveBeenCalled()
  })

  it('gives 400 that names an empty argument', async () => {
    const answer = await send(query({ ...HERO_ARGUMENTS, field: '' }))
    expectAnswer(answer, 400, { error: 'The argument field is missing.' })
  })

  it('gives 400 for a store that is not known', async () => {
    const answer = await send(query({ ...HERO_ARGUMENTS, store: 'play' }))
    expectAnswer(answer, 400, { error: 'The argument store is not "product" or "store".' })
    expect(product?.versions).not.toHaveBeenCalled()
    expect(workbench.versions).not.toHaveBeenCalled()
  })

  it('gives 404 when the store has no byte storage', async () => {
    product = undefined
    const answer = await send(query(HERO_ARGUMENTS))
    expectAnswer(answer, 404, { error: 'The store has no byte storage.' })
  })

  it('gives 403 for a foreign origin, with no version', async () => {
    const answer = await send(query(HERO_ARGUMENTS), { origin: 'https://example.com' })
    expectAnswer(answer, 403, { error: FOREIGN })
    expect(answer.text).not.toContain(H2)
    expect(product?.versions).not.toHaveBeenCalled()
  })

  it('gives 403 for a foreign Host, with no version', async () => {
    const answer = await send(query(HERO_ARGUMENTS), { headers: { Host: 'evil.example' } })
    expectAnswer(answer, 403, { error: FOREIGN })
    expect(product?.versions).not.toHaveBeenCalled()
  })

  it.each(['POST', 'PUT', 'DELETE'])('gives 405 with Allow for %s', async (method) => {
    const answer = await send(query(HERO_ARGUMENTS), { method, origin: origin() })
    expectAnswer(answer, 405, { error: 'The method is not allowed.' })
    expect(answer.headers.allow).toBe('GET')
    expect(product?.versions).not.toHaveBeenCalled()
  })

  it('gives 500 with a fixed text when the read fails', async () => {
    product?.versions.mockRejectedValueOnce(new Error('EACCES /home/ada/model'))
    const answer = await send(query(HERO_ARGUMENTS))
    expectAnswer(answer, 500, { error: 'The versions of the picture cannot be read.' })
    expect(answer.text).not.toContain('/home/ada')
  })

  it('leaves a different path to the next handler', async () => {
    for (const url of ['/other', `${PICTURE_VERSIONS_PATH}-other`, `${PICTURE_VERSIONS_PATH}/a_1`]) {
      const answer = await send(url)
      expect(answer.text).toBe('other')
    }
  })
})
