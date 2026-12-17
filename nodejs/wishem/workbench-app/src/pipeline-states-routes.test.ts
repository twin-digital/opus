// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'

import type { ListedState, PipelineHistory } from '@thrashplay/wishem-image-pipeline/node'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createPipelineStatesRoutes, PIPELINE_STATES_PATH } from '../scripts/pipeline-states-routes.ts'

const WAIT = 5000
const FOREIGN = 'The request is not from the page of the workbench.'

const state = (key: string, current: boolean, extra: Partial<ListedState> = {}): ListedState => ({
  key,
  at: '2026-12-13T14:02:11.000Z',
  size: {},
  entity: 'e_1',
  pipeline: { component: 'c_1', fields: {} },
  stages: [],
  current,
  changes: [],
  ...extra,
})

const STATES = [
  state('fnv1a64-9d1c0a11b2c3d4e5', true, { active: `sha256-${'9'.repeat(64)}` }),
  state('fnv1a64-07bb00112233aabb', false, { missing: true }),
]

let server: http.Server
let port: number
let asked: string[]
let history: PipelineHistory | undefined

const origin = () => `http://127.0.0.1:${String(port)}`

const fakeHistory = (): PipelineHistory => ({
  ready: () => Promise.resolve(),
  list: () => [],
  listStates: (asset) => {
    asked.push(asset)
    return Promise.resolve(STATES)
  },
  hashes: () => new Set(),
  idle: () => Promise.resolve(),
  close: () => undefined,
})

beforeEach(async () => {
  asked = []
  history = fakeHistory()
  const handle = createPipelineStatesRoutes({
    pageOrigin: origin,
    history: () => history,
    isImageAsset: (asset) => asset === 'hero',
  })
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

const request = (
  path: string,
  { method = 'GET', headers = {} }: { method?: string; headers?: Record<string, string | undefined> } = {},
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

const states = (asset: string, options?: Parameters<typeof request>[1]) =>
  request(`${PIPELINE_STATES_PATH}?asset=${asset}`, options)

describe('the route of the states', () => {
  it('answers 200 with the states of an asset, the first one current', async () => {
    const answer = await states('hero')

    expect([answer.status, answer.headers['cache-control']]).toEqual([200, 'no-store'])
    const body = JSON.parse(answer.text) as { states: ListedState[] }
    expect(body.states.map(({ key, current }) => [key, current])).toEqual([
      ['fnv1a64-9d1c0a11b2c3d4e5', true],
      ['fnv1a64-07bb00112233aabb', false],
    ])
    expect(body.states[1]?.missing).toBe(true)
    expect(asked).toEqual(['hero'])
  })

  it('lists the states after the open check of the history ends', async () => {
    const order: string[] = []
    history = {
      ...fakeHistory(),
      idle: () => {
        order.push('idle')
        return Promise.resolve()
      },
      listStates: () => {
        order.push('list')
        return Promise.resolve(STATES)
      },
    }
    await states('hero')

    expect(order).toEqual(['idle', 'list'])
  })

  it('answers 200 with no Origin header, as a same-origin request from the page sends it', async () => {
    expect((await states('hero', { headers: { Origin: undefined } })).status).toBe(200)
  })

  it('answers 400 with no asset', async () => {
    const answer = await request(PIPELINE_STATES_PATH)

    expect([answer.status, answer.headers['cache-control']]).toEqual([400, 'no-store'])
    expect(JSON.parse(answer.text)).toEqual({ error: 'The argument asset is missing.' })
  })

  it('answers 404 for an ID that is not an image asset', async () => {
    const answer = await states('other')

    expect([answer.status, answer.headers['cache-control']]).toEqual([404, 'no-store'])
    expect(asked).toEqual([])
  })

  it('answers 404 with no history', async () => {
    history = undefined

    expect((await states('hero')).status).toBe(404)
  })

  it.each([
    ['a foreign origin', { Origin: 'http://evil.example' }],
    ['a foreign host', { Host: 'evil.example' }],
  ])('answers 403 for %s', async (_, headers) => {
    const answer = await states('hero', { headers })

    expect([answer.status, answer.headers['cache-control']]).toEqual([403, 'no-store'])
    expect(JSON.parse(answer.text)).toEqual({ error: FOREIGN })
    expect(asked).toEqual([])
  })

  it.each(['POST', 'PUT', 'DELETE'])('answers 405 for %s', async (method) => {
    const answer = await states('hero', { method })

    expect([answer.status, answer.headers['cache-control'], answer.headers.allow]).toEqual([405, 'no-store', 'GET'])
  })

  it('leaves a different path to the next handler', async () => {
    expect((await request(`${PIPELINE_STATES_PATH}-other?asset=hero`)).text).toBe('other')
  })
})
