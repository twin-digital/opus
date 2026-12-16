// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { SaveCodeArgs, SaveCodeOutcome } from '@thrashplay/wishem-agent'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CODE_SAVE_PATH, createCodeRoutes } from './code-routes.ts'

interface Answer {
  status: number
  headers: http.IncomingHttpHeaders
  text: string
}

const GOOD = { target: 'product', path: 'scripts/Count.ts', code: 'new', base: 'old' }
const SAVED: SaveCodeOutcome = { status: 'saved', seq: 42, problems: [], more: 0 }

let server: http.Server
let port: number
let nexts: number
let saves: SaveCodeArgs[]
let outcome: SaveCodeOutcome

const origin = () => `http://127.0.0.1:${String(port)}`

beforeEach(async () => {
  nexts = 0
  saves = []
  outcome = SAVED
  const handle = createCodeRoutes(
    (args) => {
      saves.push(args)
      return Promise.resolve(outcome)
    },
    { pageOrigin: origin },
  )
  server = http.createServer((request, response) => {
    handle(request, response)
      .then((handled) => {
        if (!handled) {
          nexts += 1
          response.writeHead(404).end('other')
        }
      })
      .catch(() => {
        response.destroy()
      })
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

const send = (
  method: string,
  url: string,
  options: { body?: string; origin?: string | null; host?: string } = {},
): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const headers: Record<string, string> = { Host: options.host ?? `127.0.0.1:${String(port)}` }
    if (options.origin !== null) {
      headers.Origin = options.origin ?? origin()
    }
    if (options.body !== undefined) {
      headers['Content-Length'] = String(Buffer.byteLength(options.body))
    }
    const request = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
          text: Buffer.concat(chunks).toString('utf8'),
        })
      })
    })
    request.on('error', reject)
    request.end(options.body)
  })

const post = (body: unknown, options: Parameters<typeof send>[2] = {}) =>
  send('POST', CODE_SAVE_PATH, { ...options, body: typeof body === 'string' ? body : JSON.stringify(body) })

describe('POST /@wishem/code/save', () => {
  it('answers 200 with the outcome as JSON and passes the four fields', async () => {
    const answer = await post(GOOD)
    expect(answer.status).toBe(200)
    expect(answer.headers['content-type']).toContain('application/json')
    expect(JSON.parse(answer.text)).toEqual(SAVED)
    expect(saves).toEqual([GOOD])
  })

  it('answers 200 for a refused outcome of the save', async () => {
    outcome = { status: 'refused', text: 'scripts/Count.script.json is not a script or a view of a component type.' }
    const answer = await post({ ...GOOD, path: 'scripts/Count.script.json' })
    expect(answer.status).toBe(200)
    expect(JSON.parse(answer.text)).toEqual(outcome)
  })

  it('accepts the target workbench', async () => {
    expect((await post({ ...GOOD, target: 'workbench' })).status).toBe(200)
    expect(saves[0]?.target).toBe('workbench')
  })

  it('gives the other paths to the caller', async () => {
    const handled = await send('POST', '/@wishem/code/other', { body: '{}' })
    expect(handled.status).toBe(404)
    expect(nexts).toBe(1)
    expect(saves).toEqual([])
  })

  it.each([
    ['a foreign origin', { origin: 'http://other.example' }],
    ['no origin', { origin: null }],
    ['a foreign host', { host: 'other.example' }],
  ])('answers 403 for %s and saves nothing', async (_name, options) => {
    const answer = await post(GOOD, options)
    expect(answer.status).toBe(403)
    expect(JSON.parse(answer.text)).toEqual({ error: 'The request is not from the page of the workbench.' })
    expect(saves).toEqual([])
  })

  it.each(['GET', 'PUT', 'DELETE'])('answers 405 with Allow: POST for %s and saves nothing', async (method) => {
    const answer = await send(method, CODE_SAVE_PATH)
    expect(answer.status).toBe(405)
    expect(answer.headers.allow).toBe('POST')
    expect(saves).toEqual([])
  })

  it.each([
    ['a body that is not JSON', '{"target":'],
    ['a body that is not an object', '"x"'],
    ['an array', '[]'],
    ['null', 'null'],
    ['no code', { target: 'product', path: 'scripts/Count.ts', base: 'old' }],
    ['a code that is not a string', { ...GOOD, code: 5 }],
    ['a base that is not a string', { ...GOOD, base: null }],
    ['a path that is not a string', { ...GOOD, path: ['a'] }],
    ['a target that is not a string', { ...GOOD, target: 1 }],
    ['a target that is not product or workbench', { ...GOOD, target: 'store' }],
  ])('answers 400 for %s and saves nothing', async (_name, body) => {
    const answer = await post(body)
    expect(answer.status).toBe(400)
    expect(saves).toEqual([])
  })

  it('answers 413 for a body above 2 MiB and saves nothing', async () => {
    const answer = await post({ ...GOOD, code: 'x'.repeat(2 * 1024 * 1024) })
    expect(answer.status).toBe(413)
    expect(saves).toEqual([])
  })

  it('accepts a body of 1 MiB', async () => {
    expect((await post({ ...GOOD, code: 'x'.repeat(1024 * 1024) })).status).toBe(200)
    expect(saves).toHaveLength(1)
  })

  it('answers 500 when the save throws', async () => {
    server.close()
    const failing = createCodeRoutes(() => Promise.reject(new Error('no')), { pageOrigin: origin })
    const own = http.createServer((request, response) => {
      failing(request, response).catch(() => {
        response.destroy()
      })
    })
    await new Promise<void>((resolve) => own.listen(0, '127.0.0.1', resolve))
    const ownPort = (own.address() as AddressInfo).port
    const status = await new Promise<number>((resolve, reject) => {
      const request = http.request(
        {
          host: '127.0.0.1',
          port: ownPort,
          method: 'POST',
          path: CODE_SAVE_PATH,
          headers: { Host: `127.0.0.1:${String(port)}`, Origin: origin() },
        },
        (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        },
      )
      request.on('error', reject)
      request.end(JSON.stringify(GOOD))
    })
    own.closeAllConnections()
    await new Promise<void>((resolve) => {
      own.close(() => {
        resolve()
      })
    })
    expect(status).toBe(500)
  })
})
