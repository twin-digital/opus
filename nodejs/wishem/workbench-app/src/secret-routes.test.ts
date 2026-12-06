// @vitest-environment node
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'

import { createSecretStore, type SecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSecretRoutes, SECRETS_PATH } from '../scripts/secret-routes.ts'

const KEY_A = 'fake-key-5f2c'
const KEY_B = 'fake-key-7a91'
const FOREIGN = 'The request is not from the page of the workbench.'
const VALUE_RULE = 'A secret value has 8 to 4096 characters and no line break or control character.'

interface Answer {
  status: number
  headers: http.IncomingHttpHeaders
  text: string
  json: unknown
}

let folder: string
let file: string
let store: SecretStore
let server: http.Server
let port: number
let logs: string[]

const origin = () => `http://127.0.0.1:${String(port)}`

beforeEach(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wishem-routes-'))
  file = path.join(folder, 'store', 'secrets.json')
  store = createSecretStore({ file })
  logs = []
  for (const name of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, name).mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(' '))
    })
  }
  const handle = createSecretRoutes(store, { pageOrigin: origin })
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
  vi.restoreAllMocks()
  server.closeAllConnections()
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve()
    })
  })
  fs.rmSync(folder, { recursive: true, force: true })
})

const send = (
  method: string,
  url: string,
  options: { headers?: Record<string, string | undefined>; body?: string; origin?: string | null } = {},
): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const map = new Map<string, string | undefined>([['Host', `127.0.0.1:${String(port)}`]])
    if (options.origin !== null) {
      map.set('Origin', options.origin ?? origin())
    }
    for (const [name, value] of Object.entries(options.headers ?? {})) {
      map.set(name, value)
    }
    if (options.body !== undefined) {
      map.set('Content-Length', String(Buffer.byteLength(options.body)))
    }
    const headers = Object.fromEntries([...map].filter((entry): entry is [string, string] => entry[1] !== undefined))
    const request = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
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
    })
    request.on('error', reject)
    request.end(options.body)
  })

const put = (name: string, body: string, options: Parameters<typeof send>[2] = {}) =>
  send('PUT', `${SECRETS_PATH}/${name}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
    body,
  })

const noValue = (answer: Answer) => {
  expect(answer.text).not.toContain(KEY_A)
  expect(answer.text).not.toContain(KEY_B)
}

describe('GET /@wishem/secrets', () => {
  it('gives the file and the sorted names, with no value', async () => {
    await store.set('retro-diffusion', KEY_B)
    await store.set('fake-image', KEY_A)
    const answer = await send('GET', SECRETS_PATH)
    expect(answer.status).toBe(200)
    expect(answer.json).toEqual({ file, names: ['fake-image', 'retro-diffusion'] })
    expect(answer.headers['cache-control']).toBe('no-store')
    noValue(answer)
  })

  it('answers 200 with no Origin', async () => {
    const answer = await send('GET', SECRETS_PATH, { origin: null })
    expect(answer.status).toBe(200)
    expect(answer.json).toEqual({ file, names: [] })
  })

  it('gives 500 with the text of the store error, with no value', async () => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `not json ${KEY_A}`)
    const answer = await send('GET', SECRETS_PATH)
    expect(answer.status).toBe(500)
    expect(answer.json).toEqual({
      error: `The secret store ${file} is not correct: the text is not valid JSON.`,
    })
    expect(answer.headers['cache-control']).toBe('no-store')
    noValue(answer)
  })

  it('gives 403 for the origin of a different local port, with no name', async () => {
    await store.set('fake-image', KEY_A)
    const answer = await send('GET', SECRETS_PATH, { origin: 'http://127.0.0.1:4770' })
    expect(answer.status).toBe(403)
    expect(answer.json).toEqual({ error: FOREIGN })
    expect(answer.text).not.toContain('fake-image')
  })

  it('gives 403 for a foreign Host, with no name', async () => {
    await store.set('fake-image', KEY_A)
    const answer = await send('GET', SECRETS_PATH, { origin: null, headers: { Host: 'evil.example' } })
    expect(answer.status).toBe(403)
    expect(answer.json).toEqual({ error: FOREIGN })
    expect(answer.text).not.toContain('fake-image')
  })

  it('gives 405 with Allow for a method that is not GET', async () => {
    const answer = await send('POST', SECRETS_PATH)
    expect(answer.status).toBe(405)
    expect(answer.json).toEqual({ error: 'The method is not allowed.' })
    expect(answer.headers.allow).toBe('GET')
  })
})

describe('PUT /@wishem/secrets/<name>', () => {
  it('sets a value and gives the names', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }))
    expect(answer.status).toBe(200)
    expect(answer.json).toEqual({ names: ['fake-image'] })
    expect(answer.headers['cache-control']).toBe('no-store')
    noValue(answer)
    expect(await store.get(['fake-image'])).toEqual({ 'fake-image': KEY_A })
  })

  it('replaces a value and gives no value', async () => {
    await put('fake-image', JSON.stringify({ value: KEY_A }))
    const answer = await put('fake-image', JSON.stringify({ value: KEY_B }))
    expect(answer.status).toBe(200)
    noValue(answer)
    expect(await store.get(['fake-image'])).toEqual({ 'fake-image': KEY_B })
  })

  it('accepts a charset on the content type', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
    expect(answer.status).toBe(200)
  })

  it('gives 400 with the rule for a short value, and does not change the store', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: 'abc' }))
    expect(answer.status).toBe(400)
    expect(answer.json).toEqual({ error: VALUE_RULE })
    expect(await store.names()).toEqual([])
  })

  it('gives 400 with the rule of a name', async () => {
    const answer = await put('Fake_Image', JSON.stringify({ value: KEY_A }))
    expect(answer.status).toBe(400)
    expect(answer.json).toEqual({
      error:
        'The secret name "Fake_Image" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.',
    })
    noValue(answer)
  })

  it('gives 400 for a name with a bad escape', async () => {
    const answer = await put('%E0%A4%A', JSON.stringify({ value: KEY_A }))
    expect(answer.status).toBe(400)
    noValue(answer)
  })

  it('gives 400 with a fixed text for a body that is not JSON, and logs no value', async () => {
    const answer = await put('fake-image', `{"value": ${KEY_A}}`)
    expect(answer.status).toBe(400)
    expect(answer.json).toEqual({ error: 'The body is not JSON.' })
    noValue(answer)
    expect(logs.join('\n')).not.toContain(KEY_A)
    expect(logs).toEqual([])
  })

  it('gives 400 with a fixed text for a body with the wrong shape', async () => {
    const answer = await put('fake-image', `{"value": 7, "other": "${KEY_A}"}`)
    expect(answer.status).toBe(400)
    expect(answer.json).toEqual({ error: 'The body is not { "value": "<text>" }.' })
    noValue(answer)
    expect(logs).toEqual([])
    expect(await store.names()).toEqual([])
  })

  it('gives 400 for a string value with one more key, and stores nothing', async () => {
    const answer = await put('fake-image', '{"value":"fake-key-5f2c","other":1}')
    expect(answer.status).toBe(400)
    expect(answer.json).toEqual({ error: 'The body is not { "value": "<text>" }.' })
    expect(answer.text).not.toContain('fake-key-5f2c')
    expect(await store.names()).toEqual([])
  })

  it.each(['[]', 'null', '"text"', '{}', `{"value": ["${KEY_A}"]}`])('gives 400 for the shape %s', async (body) => {
    const answer = await put('fake-image', body)
    expect(answer.status).toBe(400)
    expect(answer.json).toEqual({ error: 'The body is not { "value": "<text>" }.' })
  })

  it('gives 415 for a foreign content type', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }), {
      headers: { 'Content-Type': 'text/plain' },
    })
    expect(answer.status).toBe(415)
    expect(answer.json).toEqual({ error: 'The content type must be application/json.' })
    expect(await store.names()).toEqual([])
  })

  it('gives 415 for no content type', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }), { headers: { 'Content-Type': undefined } })
    expect(answer.status).toBe(415)
  })

  it('gives 413 for a Content-Length above the limit', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: 'a'.repeat(16_384) }))
    expect(answer.status).toBe(413)
    expect(answer.json).toEqual({ error: 'The body has more than 16384 bytes.' })
    expect(await store.names()).toEqual([])
  })

  it('gives 413 for a body above the limit with no Content-Length', async () => {
    const body = JSON.stringify({ value: 'a'.repeat(16_384) })
    const answer = await new Promise<Answer>((resolve, reject) => {
      const request = http.request(
        {
          host: '127.0.0.1',
          port,
          method: 'PUT',
          path: `${SECRETS_PATH}/fake-image`,
          headers: { Host: `127.0.0.1:${String(port)}`, Origin: origin(), 'Content-Type': 'application/json' },
        },
        (response) => {
          let text = ''
          response.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')))
          response.on('end', () => {
            resolve({ status: response.statusCode ?? 0, headers: response.headers, text, json: JSON.parse(text) })
          })
        },
      )
      request.on('error', reject)
      request.write(body)
      request.end()
    })
    expect(answer.status).toBe(413)
    expect(answer.json).toEqual({ error: 'The body has more than 16384 bytes.' })
  })

  it('gives 403 with no Origin, and does not change the store', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }), { origin: null })
    expect(answer.status).toBe(403)
    expect(answer.json).toEqual({ error: FOREIGN })
    expect(await store.names()).toEqual([])
  })

  it('gives 403 for the origin of a different local port, with no name', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }), { origin: 'http://127.0.0.1:4770' })
    expect(answer.status).toBe(403)
    expect(answer.json).toEqual({ error: FOREIGN })
    expect(answer.text).not.toContain('fake-image')
    expect(await store.names()).toEqual([])
  })

  it('gives 403 for a foreign Host', async () => {
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }), { headers: { Host: 'evil.example' } })
    expect(answer.status).toBe(403)
    expect(answer.json).toEqual({ error: FOREIGN })
    expect(await store.names()).toEqual([])
  })

  it('gives 500 with the text of the store error', async () => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, 'not json')
    const answer = await put('fake-image', JSON.stringify({ value: KEY_A }))
    expect(answer.status).toBe(500)
    expect(answer.json).toEqual({ error: `The secret store ${file} is not correct: the text is not valid JSON.` })
    noValue(answer)
  })
})

describe('DELETE /@wishem/secrets/<name>', () => {
  it('removes a secret and gives the names', async () => {
    await store.set('fake-image', KEY_A)
    await store.set('other-key', KEY_B)
    const answer = await send('DELETE', `${SECRETS_PATH}/fake-image`)
    expect(answer.status).toBe(200)
    expect(answer.json).toEqual({ names: ['other-key'] })
    noValue(answer)
    expect(fs.readFileSync(file, 'utf8')).not.toContain(KEY_A)
  })

  it('gives 404 for a name that the store does not hold', async () => {
    const answer = await send('DELETE', `${SECRETS_PATH}/fake-image`)
    expect(answer.status).toBe(404)
    expect(answer.json).toEqual({ error: 'The secret store has no secret "fake-image".' })
  })

  it('gives 400 for a name that is not correct', async () => {
    const answer = await send('DELETE', `${SECRETS_PATH}/Fake_Image`)
    expect(answer.status).toBe(400)
  })

  it('gives 403 with no Origin, and does not change the store', async () => {
    await store.set('fake-image', KEY_A)
    const answer = await send('DELETE', `${SECRETS_PATH}/fake-image`, { origin: null })
    expect(answer.status).toBe(403)
    expect(answer.json).toEqual({ error: FOREIGN })
    expect(await store.names()).toEqual(['fake-image'])
  })

  it('gives 403 for the origin of a different local port, with no name', async () => {
    await store.set('fake-image', KEY_A)
    const answer = await send('DELETE', `${SECRETS_PATH}/fake-image`, { origin: 'http://127.0.0.1:4770' })
    expect(answer.status).toBe(403)
    expect(answer.text).not.toContain('fake-image')
    expect(await store.names()).toEqual(['fake-image'])
  })

  it('gives 405 with Allow for GET on a name', async () => {
    const answer = await send('GET', `${SECRETS_PATH}/fake-image`)
    expect(answer.status).toBe(405)
    expect(answer.json).toEqual({ error: 'The method is not allowed.' })
    expect(answer.headers.allow).toBe('PUT, DELETE')
  })
})

describe('the other paths', () => {
  it('gives false and answers nothing for a different path', async () => {
    const answer = await send('GET', '/other')
    expect(answer.status).toBe(404)
    expect(answer.text).toBe('other')
    const near = await send('GET', '/@wishem/secrets-other')
    expect(near.text).toBe('other')
  })

  it('does not let the client of an error keep the connection', async () => {
    const answer = await send('POST', SECRETS_PATH)
    expect(answer.headers.connection).toBe('close')
  })
})
