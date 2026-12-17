// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type {
  AddPropsArgs,
  AddPropsOutcome,
  NewCodeArgs,
  NewCodeOutcome,
  SaveCodeArgs,
  SaveCodeOutcome,
} from '@thrashplay/wishem-agent'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CODE_NEW_PATH, CODE_PROPS_PATH, CODE_SAVE_PATH, createCodeRoutes } from './code-routes.ts'

interface Answer {
  status: number
  headers: http.IncomingHttpHeaders
  text: string
}

const GOOD = { target: 'product', path: 'scripts/Count.ts', code: 'new', base: 'old' }
const SAVED: SaveCodeOutcome = { status: 'saved', seq: 42, problems: [], more: 0 }

const NEW_GOOD = { kind: 'script', componentType: 'ct_5b0d2c41', name: 'Player' }
const MADE: NewCodeOutcome = { status: 'made', seq: 57, path: 'scripts/Player.ts', problems: [], more: 0 }
const PROPS_GOOD = { path: 'views/Player.view.json', fields: ['fld_0c7e9a12'] }
const ADDED: AddPropsOutcome = { status: 'added', seq: 61, names: ['lives'] }

let server: http.Server
let port: number
let nexts: number
let saves: SaveCodeArgs[]
let outcome: SaveCodeOutcome
let makes: NewCodeArgs[]
let adds: AddPropsArgs[]

const origin = () => `http://127.0.0.1:${String(port)}`

beforeEach(async () => {
  nexts = 0
  saves = []
  makes = []
  adds = []
  outcome = SAVED
  const handle = createCodeRoutes(
    {
      save: (args) => {
        saves.push(args)
        return Promise.resolve(outcome)
      },
      newCode: (args) => {
        makes.push(args)
        return Promise.resolve(MADE)
      },
      addProps: (args) => {
        adds.push(args)
        return Promise.resolve(ADDED)
      },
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
    const failing = createCodeRoutes(
      {
        save: () => Promise.reject(new Error('no')),
        newCode: () => Promise.reject(new Error('no')),
        addProps: () => Promise.reject(new Error('no')),
      },
      { pageOrigin: origin },
    )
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

const BIG = 2 * 1024 * 1024

describe.each([
  {
    path: CODE_NEW_PATH,
    good: NEW_GOOD,
    outcome: MADE,
    calls: () => makes,
    bad: [
      ['a body that is not JSON', '{"kind":'],
      ['an array', '[]'],
      ['null', 'null'],
      ['a kind that is not script or view', { ...NEW_GOOD, kind: 'tool' }],
      ['no kind', { componentType: 'ct_1', name: 'Player' }],
      ['a componentType that is not a string', { ...NEW_GOOD, componentType: 5 }],
      ['a name that is not a string', { ...NEW_GOOD, name: ['a'] }],
    ] as [string, unknown][],
    large: { ...NEW_GOOD, name: 'x'.repeat(BIG) },
  },
  {
    path: CODE_PROPS_PATH,
    good: PROPS_GOOD,
    outcome: ADDED,
    calls: () => adds,
    bad: [
      ['a body that is not JSON', '{"path":'],
      ['an array', '[]'],
      ['a path that is not a string', { ...PROPS_GOOD, path: 1 }],
      ['fields that is not a list', { ...PROPS_GOOD, fields: 'fld_1' }],
      ['a field that is not a string', { ...PROPS_GOOD, fields: ['fld_1', 2] }],
      ['no fields', { path: 'views/Player.view.json' }],
      ['more than 1000 fields', { ...PROPS_GOOD, fields: Array.from({ length: 1001 }, (_v, i) => `fld_${String(i)}`) }],
    ] as [string, unknown][],
    large: { ...PROPS_GOOD, path: 'x'.repeat(BIG) },
  },
])('POST $path', ({ path, good, outcome: expected, calls, bad, large }) => {
  const call = (body: unknown, options: Parameters<typeof send>[2] = {}) =>
    send('POST', path, { ...options, body: typeof body === 'string' ? body : JSON.stringify(body) })

  it('answers 200 with the outcome as JSON and passes the fields', async () => {
    const answer = await call(good)
    expect(answer.status).toBe(200)
    expect(answer.headers['content-type']).toContain('application/json')
    expect(JSON.parse(answer.text)).toEqual(expected)
    expect(calls()).toEqual([good])
    expect(saves).toEqual([])
  })

  it('accepts a kind view, and 1000 fields', async () => {
    const body = path === CODE_NEW_PATH ? { ...good, kind: 'view' } : { ...good, fields: Array(1000).fill('fld_1') }
    expect((await call(body)).status).toBe(200)
  })

  it.each([
    ['a foreign origin', { origin: 'http://example.com' }],
    ['no origin', { origin: null }],
    ['a foreign host', { host: 'other.example' }],
  ])('answers 403 for %s and calls nothing', async (_name, options) => {
    const answer = await call(good, options)
    expect(answer.status).toBe(403)
    expect(calls()).toEqual([])
  })

  it.each(['GET', 'PUT', 'DELETE'])('answers 405 with Allow: POST for %s and calls nothing', async (method) => {
    const answer = await send(method, path)
    expect(answer.status).toBe(405)
    expect(answer.headers.allow).toBe('POST')
    expect(calls()).toEqual([])
  })

  it.each(bad)('answers 400 for %s and calls nothing', async (_name, body) => {
    expect((await call(body)).status).toBe(400)
    expect(calls()).toEqual([])
  })

  it('answers 413 for a body above 2 MiB and calls nothing', async () => {
    expect((await call(large)).status).toBe(413)
    expect(calls()).toEqual([])
  })
})
