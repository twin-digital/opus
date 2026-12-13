// @vitest-environment node
/**
 * Tests the import route with a real `http` server on port 0 and a `put` that records its calls.
 * Limits: each `fetch` has 3 s, and the longest test sends 7 of them (21 s). The test timeout is 30 s and the hook
 * timeout is 5 s. The file runs in less than 10 s.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { importPlugin } from '../scripts/import-bytes.js'
import { makeAudioFile } from './test/audio-files.js'
import {
  importHeaders,
  jpegHeader,
  pngHeader,
  webpHeader,
  send,
  startImportServer,
  type ImportServer,
  type ImportServerOptions,
} from './test/import-http.js'

vi.setConfig({ testTimeout: 30_000, hookTimeout: 5000 })

const PNG = pngHeader(2, 2)
const TYPES_TEXT = 'Use Content-Type image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, or audio/wav'
const WRONG_BODY = 'The body is not an image of the type of the request'
const WRONG_AUDIO = 'The body is not an audio file of the type of the request'

let server: ImportServer | undefined
const start = async (options?: ImportServerOptions) => {
  server = await startImportServer(options)
  return server
}
afterEach(async () => {
  await server?.close()
  server = undefined
})

const post = (path = '/import?name=ring.png', init: RequestInit = {}) =>
  send(`${server?.url ?? ''}${path}`, { method: 'POST', headers: importHeaders(), body: PNG, ...init })

const json = async (response: Response) => (await response.json()) as Record<string, unknown>

const refused = async (response: Response, status: number, error: string) => {
  expect(response.status).toBe(status)
  expect(response.headers.get('content-type')).toBe('application/json')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await json(response)).toEqual({ error })
  expect(server?.puts).toEqual([])
}

describe('the import route: the rows of the checks', () => {
  it('gives 200 with the hash and the entry of put', async () => {
    await start()
    const response = await post()
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await json(response)).toEqual({ hash: 'sha256-test', entry: { mediaType: 'image/png', size: PNG.length } })
    expect(server?.puts).toHaveLength(1)
    expect(Buffer.from(server?.puts[0]?.data ?? []).equals(Buffer.from(PNG))).toBe(true)
  })

  it('1: refuses a method that is not POST with 405 and Allow', async () => {
    await start()
    for (const method of ['GET', 'PUT', 'HEAD']) {
      const response = await send(`${server?.url ?? ''}/import?name=ring.png`, { method, headers: importHeaders() })
      expect(response.status).toBe(405)
      expect(response.headers.get('allow')).toBe('POST')
      expect(response.headers.get('connection')).toBe('close')
      if (method !== 'HEAD') {
        expect(await json(response)).toEqual({ error: 'Use POST' })
      }
    }
    expect(server?.puts).toEqual([])
  })

  it('2: refuses a missing, null, and foreign Origin with 403', async () => {
    await start()
    const origins: (string | undefined)[] = [
      undefined,
      'null',
      'https://example.com',
      'http://127.0.0.1.example.com',
      'http://localhost.evil.test:80',
    ]
    for (const origin of origins) {
      const headers = importHeaders()
      if (origin === undefined) {
        delete headers.Origin
      } else {
        headers.Origin = origin
      }
      const response = await post(undefined, { headers })
      await refused(response, 403, 'The origin is not permitted')
      expect(response.headers.get('connection')).toBe('close')
    }
  })

  it('2: permits each port of a loopback host', async () => {
    await start()
    for (const origin of ['http://localhost:1', 'http://127.0.0.1:65535', 'http://[::1]:5173']) {
      expect((await post(undefined, { headers: importHeaders({ Origin: origin }) })).status).toBe(200)
    }
  })

  it('3: needs an import type, with no parameter and no case difference', async () => {
    await start()
    for (const type of [
      'image/png; charset=binary',
      'image/jpeg; q=1',
      'Image/PNG',
      'text/plain',
      'image/gif',
      'audio/flac',
      'audio/mp3',
    ]) {
      const response = await post(undefined, { headers: importHeaders({ 'Content-Type': type }) })
      await refused(response, 415, TYPES_TEXT)
    }
    const headers = importHeaders()
    delete headers['Content-Type']
    await refused(await post(undefined, { headers, body: undefined, method: 'POST' }), 415, TYPES_TEXT)
  })

  it('4: needs a name of 1 to 255 units with no control character', async () => {
    await start()
    const bad = [
      '/import',
      '/import?name=',
      `/import?name=${'a'.repeat(256)}`,
      '/import?name=a%0Ab',
      '/import?name=a%00b',
    ]
    for (const path of bad) {
      await refused(await post(path), 400, 'The name is not correct')
    }
    expect((await post(`/import?name=${'a'.repeat(255)}`)).status).toBe(200)
    expect((await post(`/import?name=${'a'.repeat(254)}%F0%9F%92%8D`)).status).toBe(400)
  })

  it('4: a malformed percent form does not throw', async () => {
    await start()
    expect((await post('/import?name=100%25%ZZ.png')).status).toBe(200)
    expect(server?.puts[0]?.options?.name).toBe('100%%ZZ')
    expect((await post('/import?name=%')).status).toBe(200)
  })

  it('5: refuses a Content-Length over the limit with 413', async () => {
    await start({ limits: { maxBytes: 100 } })
    const response = await post(undefined, { body: new Uint8Array(101) })
    await refused(response, 413, 'The body has more than 100 bytes')
    expect(response.headers.get('connection')).toBe('close')
  })

  it('6: refuses with no product with 503', async () => {
    await start({ noProduct: true })
    await refused(await post(), 503, 'The workbench has no product')
  })

  it('gives the first status when two checks fail', async () => {
    await start({ noProduct: true })
    const wrong = await post('/import', { method: 'PUT', headers: { Origin: 'https://example.com' } })
    expect(wrong.status).toBe(405)
    const origin = await post('/import', { headers: { Origin: 'https://example.com', 'Content-Type': 'text/plain' } })
    expect(origin.status).toBe(403)
    const type = await post('/import', { headers: importHeaders({ 'Content-Type': 'text/plain' }) })
    expect(type.status).toBe(415)
    expect((await post('/import')).status).toBe(400)
    expect((await post('/import?name=a')).status).toBe(503)
  })
})

describe('the import route: the body', () => {
  it.each([
    ['0 wide', 0, 1, 415],
    ['16384 wide', 16384, 1, 200],
    ['16385 wide', 16385, 1, 415],
    ['4294967295 wide', 4294967295, 1, 415],
    ['0 high', 1, 0, 415],
    ['8192 by 8192', 8192, 8192, 200],
    ['16384 by 4096', 16384, 4096, 200],
    ['8193 by 8192', 8193, 8192, 415],
    ['16384 by 16384', 16384, 16384, 415],
  ])('10: a PNG header %s gives %i', async (_name, width, height, status) => {
    await start()
    const response = await post(undefined, { body: pngHeader(width, height) })
    expect(response.status).toBe(status)
    if (status === 415) {
      expect(await json(response)).toEqual({ error: WRONG_BODY })
      expect(server?.puts).toEqual([])
    }
  })

  it('10: refuses a PNG with a wrong first byte with 415', async () => {
    await start()
    const body = pngHeader(2, 2)
    body[0] = 0
    await refused(await post(undefined, { body }), 415, WRONG_BODY)
  })

  it('10: refuses an SVG, a JPEG, a text, and no byte with image/png with 415', async () => {
    await start()
    const bodies = [
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"></svg>'),
      new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]),
      new TextEncoder().encode('hello'),
      new Uint8Array(0),
    ]
    for (const body of bodies) {
      await refused(await post(undefined, { body }), 415, WRONG_BODY)
    }
  })
})

describe('the import route: a JPEG body and a WebP body', () => {
  const postAs = (type: string, body: Uint8Array<ArrayBuffer>, name = 'x') =>
    post(`/import?name=${name}`, { headers: importHeaders({ 'Content-Type': type }), body })

  it('10: gives 200 for a JPEG with image/jpeg and a WebP with image/webp', async () => {
    await start()
    expect((await postAs('image/jpeg', jpegHeader(8, 8), 'gold.jpg')).status).toBe(200)
    expect((await postAs('image/webp', webpHeader(8, 8), 'gold.webp')).status).toBe(200)
    expect(server?.puts.map((put) => put.options?.name)).toEqual(['gold', 'gold'])
  })

  it('10: refuses a body of a different type than the request with 415', async () => {
    await start()
    const cases: [string, Uint8Array<ArrayBuffer>][] = [
      ['image/png', jpegHeader(8, 8)],
      ['image/jpeg', PNG],
      ['image/jpeg', webpHeader(8, 8)],
      ['image/webp', PNG],
      ['image/webp', jpegHeader(8, 8)],
      ['image/jpeg', new Uint8Array(0)],
    ]
    for (const [type, body] of cases) {
      await refused(await postAs(type, body), 415, WRONG_BODY)
    }
  })

  it.each([
    ['0 wide', 0, 1, 415],
    ['16384 wide', 16384, 1, 200],
    ['16385 wide', 16385, 1, 415],
    ['0 high', 1, 0, 415],
    ['8192 by 8192', 8192, 8192, 200],
    ['8193 by 8192', 8193, 8192, 415],
    ['16384 by 16384', 16384, 16384, 415],
  ])('10: a JPEG header %s gives %i', async (_name, width, height, status) => {
    await start()
    const response = await postAs('image/jpeg', jpegHeader(width, height))
    expect(response.status).toBe(status)
    if (status === 415) {
      expect(await json(response)).toEqual({ error: WRONG_BODY })
      expect(server?.puts).toEqual([])
    }
  })
})

describe('the import route: the name that put gets', () => {
  it.each([
    ['Gold Ring.png', 'Gold Ring'],
    ['../../x/../Gold Ring.png', 'Gold Ring'],
    ['C:\\x\\Gold Ring.PNG', 'Gold Ring'],
    ['ring.png.png', 'ring.png'],
    ['gold.JPEG', 'gold'],
    ['gold.webp.jpg', 'gold.webp'],
    ['gold.jpg', 'gold'],
    ['gold.Webp', 'gold'],
    ['gold.gif', 'gold.gif'],
    ['.jpg', undefined],
    ['.webp', undefined],
    ['.png', undefined],
    ['x/', undefined],
  ])('%s gives %s', async (name, stem) => {
    await start()
    expect((await post(`/import?name=${encodeURIComponent(name)}`)).status).toBe(200)
    expect(server?.puts).toHaveLength(1)
    expect(server?.puts[0]?.options?.name).toBe(stem)
    if (stem === undefined) {
      expect(server?.puts[0]?.options).not.toHaveProperty('name')
    }
  })
})

describe('the import route: the paths', () => {
  it('passes a different path to next', async () => {
    await start()
    for (const path of ['/import/x', '/imports', '/', '//import']) {
      const response = await send(`${server?.url ?? ''}${path}`, { method: 'POST', headers: importHeaders() })
      expect(await response.text()).toBe('next')
    }
    expect(server?.nexts).toHaveLength(4)
  })

  it('passes a URL that URL refuses to next', () => {
    const plugin = importPlugin(() => undefined, { log: () => undefined })
    let middleware: ((request: unknown, response: unknown, next: () => void) => void) | undefined
    ;(plugin.configureServer as (server: unknown) => void)({
      middlewares: {
        use: (callback: typeof middleware) => {
          middleware = callback
        },
      },
    })
    return new Promise<void>((resolve) => {
      const response = { writeHead: () => expect.unreachable(), end: () => expect.unreachable() }
      middleware?.({ url: 'http://[bad', method: 'POST', headers: {} }, response, resolve)
    })
  })
})

describe('the import route: a failure of put', () => {
  it('gives 503 for a refusal, with one line, and the next request gets 200', async () => {
    let refuse = true
    await start({
      put: (data) =>
        Promise.resolve(
          refuse ?
            { ok: false, reason: 'not-running', problems: [] }
          : { ok: true, hash: 'sha256-test', entry: { mediaType: 'image/png', size: data.length } },
        ),
    })
    const response = await post()
    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const text = await response.text()
    expect(JSON.parse(text)).toEqual({ error: 'The workbench does not run' })
    expect(text).not.toContain('not-running')
    expect(server?.logs).toHaveLength(1)
    expect(server?.logs[0]).toContain('not-running')
    expect(server?.logs[0]).not.toContain('\n')
    refuse = false
    expect((await post()).status).toBe(200)
  })

  it.each([
    ['rejects', () => Promise.reject(new Error('disk full /secret/path'))],
    [
      'throws',
      () => {
        throw new Error('disk full /secret/path')
      },
    ],
  ])('gives 500 when put %s, with one line, no unhandled rejection, and the next request gets 200', async (_n, bad) => {
    let fail = true
    await start({
      put: (data) =>
        fail ? bad() : (
          Promise.resolve({ ok: true, hash: 'sha256-test', entry: { mediaType: 'image/png', size: data.length } })
        ),
    })
    const response = await post()
    expect(response.status).toBe(500)
    const text = await response.text()
    expect(JSON.parse(text)).toEqual({ error: 'The import failed' })
    expect(text).not.toContain('disk full')
    expect(server?.logs).toEqual(['wishem: error: the import failed (disk full /secret/path)'])
    fail = false
    expect((await post()).status).toBe(200)
    expect(server?.unhandled).toEqual([])
  })
})

describe('the import route: audio files', () => {
  const postAs = (type: string, body: Uint8Array, name: string) =>
    post(`/import?name=${encodeURIComponent(name)}`, {
      headers: importHeaders({ 'Content-Type': type }),
      body: body as Uint8Array<ArrayBuffer>,
    })

  it('gives 200 for the OGG files of 1.6 MB and 3.5 MB, an MP3 file, and a WAV file', async () => {
    await start()
    const files: [string, string, Uint8Array][] = [
      ['audio/ogg', 'theme.ogg', await makeAudioFile('ogg', 1_600_000)],
      ['audio/ogg', 'battle.ogg', await makeAudioFile('ogg', 3_500_000)],
      ['audio/mpeg', 'step.mp3', await makeAudioFile('mp3', 20_000)],
      ['audio/wav', 'coin.wav', await makeAudioFile('wav', 8000)],
    ]
    for (const [type, name, body] of files) {
      const response = await postAs(type, body, name)
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-store')
    }
    expect(server?.puts.map((put) => put.options?.name)).toEqual(['theme', 'battle', 'step', 'coin'])
    expect(server?.puts.map((put) => put.data.length)).toEqual(files.map(([, , body]) => body.length))
  })

  it.each([
    ['Theme.OGG', 'audio/ogg', 'ogg', 'Theme'],
    ['step.mp3', 'audio/mpeg', 'mp3', 'step'],
    ['coin.wav.wav', 'audio/wav', 'wav', 'coin.wav'],
    ['.ogg', 'audio/ogg', 'ogg', undefined],
  ] as const)('%s gives the stem %s', async (name, type, kind, stem) => {
    await start()
    expect((await postAs(type, await makeAudioFile(kind, 2000), name)).status).toBe(200)
    expect(server?.puts[0]?.options?.name).toBe(stem)
    if (stem === undefined) {
      expect(server?.puts[0]?.options).not.toHaveProperty('name')
    }
  })

  it('refuses a body of a different type than the request with 415', async () => {
    await start()
    const cases: [string, Uint8Array, string][] = [
      ['audio/ogg', PNG, 'x.ogg'],
      ['audio/mpeg', await makeAudioFile('wav', 2000), 'x.mp3'],
      ['audio/wav', new TextEncoder().encode('hello'), 'x.wav'],
      ['audio/ogg', new Uint8Array(0), 'x.ogg'],
      ['audio/ogg', await makeAudioFile('mp3', 2000), 'x.ogg'],
    ]
    for (const [type, body, name] of cases) {
      await refused(await postAs(type, body, name), 415, WRONG_AUDIO)
    }
  })

  it('refuses an audio file with an image type, and an image with an audio type', async () => {
    await start()
    await refused(await postAs('image/png', await makeAudioFile('ogg', 2000), 'x.png'), 415, WRONG_BODY)
    await refused(await postAs('audio/wav', jpegHeader(8, 8), 'x.wav'), 415, WRONG_AUDIO)
  })
})
