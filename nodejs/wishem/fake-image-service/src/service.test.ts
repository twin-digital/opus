import { createHash } from 'node:crypto'
import { connect } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FAKE_PNG, FAKE_PNG_HASH, FAKE_PNG_SIZE, FAKE_PNGS } from './fake-png.js'
import {
  FAKE_ANIMATE_PATH,
  FAKE_IMAGE_PATH,
  FAKE_TILESET_PATH,
  FAKE_TILESETS_PATH,
  startFakeImageService,
} from './service.js'
import type { FakeImageService, FakeImageServiceOptions, FakeRequest } from './service.js'

const KEY = 'fake-key-5f2c'
const OTHER_KEY = 'other-key-91ab'
const TEST_TIMEOUT = 40_000
// Each wait has a limit of at least 3 times its expected time (0.2 s) and less than the test timeout.
const WAIT_MS = 3000
const MIB = 1024 * 1024

const GENERATE_PATH = '/v2/generate-image-v2'
const EDIT_PATH = '/v2/edit-images-v2'
const PNG_BASE64 = Buffer.from(FAKE_PNG).toString('base64')
const IMAGE_PATHS = [FAKE_IMAGE_PATH, GENERATE_PATH, EDIT_PATH]

const VALID = { description: 'a green slime', image_size: { width: 64, height: 64 }, no_background: true }

const within = <T>(promise: Promise<T>, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${label}`))
    }, WAIT_MS)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

describe('the fake image service', { timeout: TEST_TIMEOUT }, () => {
  let service: FakeImageService | undefined
  let logged: FakeRequest[]
  let waiters: ((entry: FakeRequest) => void)[]

  const start = async (key = KEY, images?: 'same' | 'sequence', options: Partial<FakeImageServiceOptions> = {}) => {
    service = await startFakeImageService({
      ...options,
      key,
      ...(images ? { images } : {}),
      onLog: (entry) => {
        logged.push(entry)
        waiters.splice(0).forEach((resolve) => {
          resolve(entry)
        })
      },
    })
    return service
  }

  const nextLog = () =>
    within(
      new Promise<FakeRequest>((resolve) => {
        waiters.push(resolve)
      }),
      'onLog',
    )

  const post = (
    target: FakeImageService,
    body: unknown = VALID,
    headers: Record<string, string> = { authorization: `Bearer ${KEY}` },
    init: RequestInit = {},
  ) =>
    fetch(`${target.url}${FAKE_IMAGE_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      ...init,
    })

  beforeEach(() => {
    logged = []
    waiters = []
  })

  afterEach(async () => {
    await service?.close()
    service = undefined
  })

  const imageOf = async (response: Response) => {
    const json = (await response.json()) as { image: { base64: string } }
    return new Uint8Array(Buffer.from(json.image.base64.split('base64,')[1] ?? '', 'base64'))
  }

  describe('the images', () => {
    it.each([undefined, 'same'] as const)('gives FAKE_PNG for each request with images %s', async (images) => {
      const running = await start(KEY, images)
      expect(await imageOf(await post(running))).toEqual(FAKE_PNG)
      expect(await imageOf(await post(running))).toEqual(FAKE_PNG)
    })

    it('gives the files of FAKE_PNGS in order with images sequence, then starts again', async () => {
      const running = await start(KEY, 'sequence')
      for (let index = 0; index < 10; index++) {
        expect(await imageOf(await post(running))).toEqual(FAKE_PNGS[index % 8])
      }
    })

    it('uses no file for a request that gets no image', async () => {
      const running = await start(KEY, 'sequence')
      expect((await post(running, VALID, {})).status).toBe(401)
      expect((await post(running, { description: '' })).status).toBe(422)
      running.failNext(529, { detail: 'Rate limit exceeded' })
      expect((await post(running)).status).toBe(529)
      expect(await imageOf(await post(running))).toEqual(FAKE_PNGS[0])
      expect(await imageOf(await post(running))).toEqual(FAKE_PNGS[1])
    })

    it('gives held requests their files in the order of arrival', async () => {
      const running = await start(KEY, 'sequence')
      running.hold()
      const responses: Promise<Response>[] = []
      for (let index = 0; index < 3; index++) {
        const arrived = running.nextRequest()
        responses.push(post(running))
        await within(arrived, 'the arrival')
      }
      running.release()
      const images = await Promise.all(responses.map(async (response) => imageOf(await response)))
      expect(images).toEqual(FAKE_PNGS.slice(0, 3))
    })

    it('gives a file to a held request that the client stops', async () => {
      const running = await start(KEY, 'sequence')
      running.hold()
      const controller = new AbortController()
      const firstArrived = running.nextRequest()
      const first = post(running, VALID, undefined, { signal: controller.signal }).catch(() => 'aborted')
      await within(firstArrived, 'the first arrival')
      const secondArrived = running.nextRequest()
      const second = post(running)
      await within(secondArrived, 'the second arrival')
      const aborted = nextLog()
      controller.abort()
      expect(await within(first, 'abort')).toBe('aborted')
      expect((await aborted).status).toBe('aborted')
      running.release()
      expect(await imageOf(await within(second, 'the second response'))).toEqual(FAKE_PNGS[1])
    })
  })

  describe('the start', () => {
    it('listens on 127.0.0.1 at a port that is not 0, with the URL of that port', async () => {
      const running = await start()
      expect(running.port).toBeGreaterThan(0)
      expect(running.url).toBe(`http://127.0.0.1:${running.port}`)
      const response = await post(running)
      expect(response.status).toBe(200)
    })

    it('refuses a connection to 127.0.0.2 on its port', async () => {
      const running = await start()
      await expect(
        new Promise((resolve, reject) => {
          const socket = connect(running.port, '127.0.0.2')
          socket.on('connect', () => {
            socket.destroy()
            resolve('connected')
          })
          socket.on('error', reject)
        }),
      ).rejects.toThrow('ECONNREFUSED')
    })

    it('fails with an empty key and opens no port', async () => {
      await expect(startFakeImageService({ key: '' })).rejects.toThrow('The key of the fake image service is empty.')
    })

    it('rejects when the port is in use', async () => {
      const first = await start()
      await expect(startFakeImageService({ key: KEY, port: first.port })).rejects.toThrow()
    })
  })

  describe('the key', () => {
    it('gives 401 with no Authorization header and logs auth missing', async () => {
      const running = await start()
      const response = await post(running, VALID, {})
      expect(response.status).toBe(401)
      expect(response.headers.get('content-type')).toContain('application/json')
      expect(await response.json()).toEqual({ detail: 'Invalid API token' })
      expect(running.requests()[0]).toMatchObject({ auth: 'missing', status: 401 })
    })

    it('gives 401 with a wrong key and logs auth wrong', async () => {
      const running = await start()
      const response = await post(running, VALID, { authorization: `Bearer ${OTHER_KEY}` })
      expect(response.status).toBe(401)
      expect(await response.json()).toEqual({ detail: 'Invalid API token' })
      expect(running.requests()[0]).toMatchObject({ auth: 'wrong', status: 401 })
    })

    it('gives 401 for a key that is not a Bearer key', async () => {
      const running = await start()
      const response = await post(running, VALID, { authorization: KEY })
      expect(response.status).toBe(401)
      expect(running.requests()[0]?.auth).toBe('wrong')
    })

    it('gives 401 before 422 for a body that is not valid', async () => {
      const running = await start()
      const response = await post(running, 'not json', {})
      expect(response.status).toBe(401)
    })

    it('gives no image without the key', async () => {
      const running = await start()
      const response = await post(running, VALID, { authorization: `Bearer ${OTHER_KEY}` })
      expect(JSON.stringify(await response.json())).not.toContain('base64')
    })
  })

  describe('the known PNG', () => {
    it('gives 200 and the bytes of FAKE_PNG, with the hash and the size of the exports', async () => {
      const running = await start()
      const response = await post(running)
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('application/json')
      const json = (await response.json()) as { usage: unknown; image: { type: string; base64: string } }
      expect(json.usage).toEqual({ type: 'usd', usd: 0.08 })
      expect(json.image.type).toBe('base64')
      const prefix = 'data:image/png;base64,'
      expect(json.image.base64.startsWith(prefix)).toBe(true)
      const bytes = Buffer.from(json.image.base64.slice(prefix.length), 'base64')
      expect(new Uint8Array(bytes)).toEqual(FAKE_PNG)
      expect(`sha256-${createHash('sha256').update(bytes).digest('hex')}`).toBe(FAKE_PNG_HASH)
      expect(bytes.readUInt32BE(16)).toBe(FAKE_PNG_SIZE.width)
      expect(bytes.readUInt32BE(20)).toBe(FAKE_PNG_SIZE.height)
    })

    it('gives the same bytes for each size', async () => {
      const running = await start()
      const small = await (await post(running, { ...VALID, image_size: { width: 16, height: 16 } })).text()
      const large = await (await post(running, { description: 'x', image_size: { width: 512, height: 512 } })).text()
      expect(small).toBe(large)
    })
  })

  describe('the body', () => {
    it.each([
      ['a width over the limit', { ...VALID, image_size: { width: 1000, height: 64 } }],
      ['a width that is not a multiple of 4', { ...VALID, image_size: { width: 62, height: 64 } }],
      ['no_background with an area over 65536', { ...VALID, image_size: { width: 300, height: 300 } }],
      ['no description', { image_size: { width: 64, height: 64 } }],
      ['the key style', { ...VALID, style: 'pixel' }],
      ['text that is not JSON', 'not json'],
    ])('gives 422 with a detail list for %s', async (_name, body) => {
      const running = await start()
      const response = await post(running, body)
      expect(response.status).toBe(422)
      const json = (await response.json()) as { detail: { loc: unknown; msg: unknown; type: unknown }[] }
      expect(json.detail).toHaveLength(1)
      expect(json.detail[0]).toEqual({
        loc: expect.any(Array) as unknown,
        msg: expect.any(String) as unknown,
        type: expect.any(String) as unknown,
      })
      expect(JSON.stringify(json)).not.toContain('base64')
    })

    it('gives the exact body of FastAPI for a width over the limit', async () => {
      const running = await start()
      const response = await post(running, { ...VALID, image_size: { width: 1000, height: 64 } })
      expect(response.status).toBe(422)
      expect(response.headers.get('content-type')).toContain('application/json')
      expect(await response.json()).toEqual({
        detail: [{ loc: ['body', 'image_size', 'width'], msg: 'Not a valid value.', type: 'value_error' }],
      })
    })

    it('reports the first problem only', async () => {
      const running = await start()
      const response = await post(running, { image_size: VALID.image_size, style: 'x', extra: 1 })
      expect(response.status).toBe(422)
      const json = (await response.json()) as { detail: { loc: string[]; type: string }[] }
      expect(json.detail).toHaveLength(1)
      expect(json.detail[0]).toMatchObject({ loc: ['body', 'description'], type: 'missing' })
    })

    it('logs the parsed body, and the text of a body that is not JSON', async () => {
      const running = await start()
      await post(running, VALID)
      await post(running, 'not json')
      expect(running.requests().map((entry) => entry.body)).toEqual([VALID, 'not json'])
    })

    it('logs an empty body as the empty text', async () => {
      const running = await start()
      await post(running, '')
      expect(running.requests().map((entry) => entry.body)).toEqual([''])
    })
  })

  describe('the paths and methods', () => {
    it('gives 404 for another path and 405 for another method, and logs both', async () => {
      const running = await start()
      const other = await fetch(`${running.url}/v2/create-image-pixflux`, {
        method: 'POST',
        headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify(VALID),
      })
      expect(other.status).toBe(404)
      expect(await other.json()).toEqual({ detail: 'Not Found' })
      const get = await fetch(`${running.url}${FAKE_IMAGE_PATH}`, { headers: { authorization: `Bearer ${KEY}` } })
      expect(get.status).toBe(405)
      expect(await get.json()).toEqual({ detail: 'Method Not Allowed' })
      expect(running.requests()).toMatchObject([
        { seq: 1, method: 'POST', path: '/v2/create-image-pixflux', status: 404 },
        { seq: 2, method: 'GET', path: FAKE_IMAGE_PATH, status: 405 },
      ])
    })

    it('gives 404 before 401 and 405 before 401', async () => {
      const running = await start()
      const other = await fetch(`${running.url}/other`, { method: 'POST' })
      expect(other.status).toBe(404)
      const get = await fetch(`${running.url}${FAKE_IMAGE_PATH}`)
      expect(get.status).toBe(405)
    })
  })

  describe('a body over 1 MiB', () => {
    it('gives 413 with the body, no network error, and null in the log', async () => {
      const running = await start()
      const response = await post(running, 'a'.repeat(MIB + 1))
      expect(response.status).toBe(413)
      expect(response.headers.get('connection')).toBe('close')
      expect(await response.json()).toEqual({ detail: 'Request too large' })
      expect(running.requests()).toMatchObject([{ seq: 1, body: null, status: 413 }])
    })

    it('gives 413 before 401', async () => {
      const running = await start()
      const response = await post(running, 'a'.repeat(MIB + 1), {})
      expect(response.status).toBe(413)
    })

    it('does not give 413 for a body of exactly 1 MiB', async () => {
      const running = await start()
      const response = await post(running, 'a'.repeat(MIB))
      expect(response.status).toBe(422)
    })

    it('serves the next request after a 413', async () => {
      const running = await start()
      await post(running, 'a'.repeat(MIB + 1))
      const response = await post(running)
      expect(response.status).toBe(200)
    })
  })

  describe('the log', () => {
    it('logs three requests in the order of arrival', async () => {
      const running = await start()
      await post(running)
      await post(running, VALID, { authorization: `Bearer ${OTHER_KEY}` })
      await post(running, VALID, {})
      expect(running.requests()).toEqual([
        { seq: 1, method: 'POST', path: FAKE_IMAGE_PATH, auth: 'ok', body: VALID, status: 200 },
        { seq: 2, method: 'POST', path: FAKE_IMAGE_PATH, auth: 'wrong', body: VALID, status: 401 },
        { seq: 3, method: 'POST', path: FAKE_IMAGE_PATH, auth: 'missing', body: VALID, status: 401 },
      ])
    })

    it('calls onLog once for each entry with its final status', async () => {
      const running = await start()
      await post(running)
      await post(running, VALID, {})
      expect(logged.map((entry) => [entry.seq, entry.status])).toEqual([
        [1, 200],
        [2, 401],
      ])
    })

    it('gives copies from requests()', async () => {
      const running = await start()
      await post(running)
      const entry = running.requests()[0] as { status: unknown }
      entry.status = 999
      expect(running.requests()[0]?.status).toBe(200)
    })

    it('holds neither key in the log, the entries, nor the onLog calls', async () => {
      const running = await start()
      await post(running)
      await post(running, VALID, { authorization: `Bearer ${OTHER_KEY}` })
      await post(running, VALID, {})
      const text = JSON.stringify([running.requests(), logged])
      expect(text).not.toContain(KEY)
      expect(text).not.toContain(OTHER_KEY)
      expect(text).toContain('"auth":"ok"')
    })
  })

  describe('hold and release', () => {
    it('holds a response after the request is logged, and sends it after release', async () => {
      const running = await start()
      const arrived = running.nextRequest()
      running.hold()
      let settled = false
      const pending = post(running).then((response) => {
        settled = true
        return response
      })
      const entry = await within(arrived, 'nextRequest')
      expect(entry).toMatchObject({ seq: 1, auth: 'ok', status: null })
      expect(settled).toBe(false)
      expect(running.requests()[0]?.status).toBeNull()
      running.release()
      const response = await within(pending, 'response')
      expect(response.status).toBe(200)
      expect(running.requests()[0]?.status).toBe(200)
    })

    it('resolves nextRequest with the first request that arrives after the call', async () => {
      const running = await start()
      await post(running)
      const arrived = running.nextRequest()
      await post(running, { ...VALID, description: 'second' })
      expect((await within(arrived, 'nextRequest')).seq).toBe(2)
    })

    it('turns hold off at release, so later requests are not held', async () => {
      const running = await start()
      running.hold()
      const arrived = running.nextRequest()
      const pending = post(running)
      await within(arrived, 'nextRequest')
      running.release()
      await within(pending, 'first response')
      const second = await within(post(running), 'second response')
      expect(second.status).toBe(200)
    })

    it('releases each held response', async () => {
      const running = await start()
      running.hold()
      const firstArrived = running.nextRequest()
      const first = post(running)
      await within(firstArrived, 'first')
      const secondArrived = running.nextRequest()
      const second = post(running)
      await within(secondArrived, 'second')
      running.release()
      expect((await within(first, 'first response')).status).toBe(200)
      expect((await within(second, 'second response')).status).toBe(200)
    })

    it('does not hold a response before hold() is called', async () => {
      const running = await start()
      const response = await within(post(running), 'response')
      expect(response.status).toBe(200)
    })

    it('sets the status aborted for a held request that the client stops, and sends nothing at release', async () => {
      const running = await start()
      running.hold()
      const arrived = running.nextRequest()
      const controller = new AbortController()
      const pending = post(running, VALID, undefined, { signal: controller.signal }).then(
        () => 'response',
        () => 'aborted',
      )
      await within(arrived, 'nextRequest')
      const aborted = nextLog()
      controller.abort()
      expect(await within(pending, 'abort')).toBe('aborted')
      expect((await aborted).status).toBe('aborted')
      expect(running.requests()[0]?.status).toBe('aborted')
      running.release()
      expect(running.requests()[0]?.status).toBe('aborted')
      expect(logged).toHaveLength(1)
    })
  })

  describe('failNext', () => {
    it('gives the status and the body once, then the image again', async () => {
      const running = await start()
      running.failNext(529, { detail: 'Rate limit exceeded' })
      const first = await post(running)
      expect(first.status).toBe(529)
      expect(await first.json()).toEqual({ detail: 'Rate limit exceeded' })
      const second = await post(running)
      expect(second.status).toBe(200)
      expect(running.requests().map((entry) => entry.status)).toEqual([529, 200])
    })

    it('keeps a queue, in order', async () => {
      const running = await start()
      running.failNext(500, { detail: 'a' })
      running.failNext(503, { detail: 'b' })
      expect((await post(running)).status).toBe(500)
      expect((await post(running)).status).toBe(503)
      expect((await post(running)).status).toBe(200)
    })

    it('does not use an item for a request with no key, a body that is not valid, or another path', async () => {
      const running = await start()
      running.failNext(529, { detail: 'Rate limit exceeded' })
      expect((await post(running, VALID, {})).status).toBe(401)
      expect((await post(running, { description: 'x' })).status).toBe(422)
      expect((await fetch(`${running.url}/other`, { method: 'POST' })).status).toBe(404)
      expect((await post(running)).status).toBe(529)
    })

    it('works with hold', async () => {
      const running = await start()
      running.failNext(529, { detail: 'Rate limit exceeded' })
      running.hold()
      const arrived = running.nextRequest()
      const pending = post(running)
      await within(arrived, 'nextRequest')
      running.release()
      expect((await within(pending, 'response')).status).toBe(529)
    })
  })

  describe('close', () => {
    it('gives each held request the status aborted and one onLog call, fails the client, and refuses new connections', async () => {
      const running = await start()
      running.hold()
      const arrived = running.nextRequest()
      const outcome = post(running).then(
        () => 'response',
        () => 'network error',
      )
      await within(arrived, 'nextRequest')
      expect(logged).toHaveLength(0)
      await within(running.close(), 'close')
      expect(await within(outcome, 'client')).toBe('network error')
      expect(running.requests()[0]?.status).toBe('aborted')
      expect(logged.map((entry) => [entry.seq, entry.status])).toEqual([[1, 'aborted']])
      await expect(post(running)).rejects.toThrow()
      await expect(
        new Promise((resolve, reject) => {
          const socket = connect(running.port, '127.0.0.1')
          socket.on('connect', () => {
            socket.destroy()
            resolve('connected')
          })
          socket.on('error', reject)
        }),
      ).rejects.toThrow()
    })

    it('resolves a second call with no error', async () => {
      const running = await start()
      await running.close()
      await expect(running.close()).resolves.toBeUndefined()
    })

    it('ends an open keep-alive connection', async () => {
      const running = await start()
      await post(running)
      await within(running.close(), 'close')
      await expect(post(running)).rejects.toThrow()
    })
  })

  describe('two requests at the same time', () => {
    it('gives each its own entry in the order of arrival', async () => {
      const running = await start()
      const responses = await Promise.all([post(running), post(running, VALID, {})])
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401])
      expect(running.requests().map((entry) => entry.seq)).toEqual([1, 2])
    })
  })

  const postTo = (target: FakeImageService, path: string, body: unknown = VALID, key = KEY) =>
    within(
      fetch(`${target.url}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
      }),
      `POST ${path}`,
    )

  const readJob = (target: FakeImageService, id: string, key = KEY) =>
    within(
      fetch(`${target.url}/v2/background-jobs/${id}`, { headers: { authorization: `Bearer ${key}` } }),
      'the job read',
    )

  const jobIdOf = async (response: Response) =>
    ((await response.json()) as { background_job_id: string }).background_job_id

  const DATA_IMAGE = { type: 'base64', base64: `data:image/png;base64,${PNG_BASE64}` }
  const USAGE = { type: 'usd', usd: 0.08 }
  // The picture of a completed job, as the real service gives it: plain base64 in `last_response.images`.
  const JOB_IMAGE = { type: 'base64', width: 32, height: 32, base64: PNG_BASE64 }

  describe('the endpoints of the generate stage', () => {
    const reference = {
      image: { type: 'base64', base64: PNG_BASE64, format: 'png' },
      size: { width: 32, height: 32 },
      usage_description: 'hero',
    }

    it('answers generate-image-v2 with one picture and logs the usage description of the reference', async () => {
      const running = await start()
      const body = { ...VALID, reference_images: [reference] }
      const response = await postTo(running, GENERATE_PATH, body)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ usage: USAGE, image: DATA_IMAGE })
      expect(running.requests()).toEqual([
        { seq: 1, method: 'POST', path: GENERATE_PATH, auth: 'ok', body, status: 200 },
      ])
    })

    it('answers edit-images-v2 with one picture and logs the endpoint and the body', async () => {
      const running = await start()
      const body = { description: 'longer wings', images: [reference] }
      const response = await postTo(running, EDIT_PATH, body)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ usage: USAGE, image: DATA_IMAGE })
      expect(running.requests()).toMatchObject([{ path: EDIT_PATH, body, status: 200 }])
    })

    it.each([GENERATE_PATH, EDIT_PATH])('needs the key for %s', async (path) => {
      const running = await start()
      const response = await postTo(running, path, VALID, OTHER_KEY)
      expect(response.status).toBe(401)
      expect(await response.json()).toEqual({ detail: 'Invalid API token' })
      expect(running.requests()[0]).toMatchObject({ path, auth: 'wrong', status: 401 })
    })

    it('gives the next known picture to each endpoint in order', async () => {
      const running = await start(KEY, 'sequence')
      for (const [index, path] of IMAGE_PATHS.entries()) {
        expect(await imageOf(await postTo(running, path))).toEqual(FAKE_PNGS[index])
      }
    })
  })

  describe('the mode plain', () => {
    it.each(IMAGE_PATHS)('gives plain base64 with a format for %s', async (path) => {
      const running = await start(KEY, 'same', { plain: true })
      const response = await postTo(running, path)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        usage: USAGE,
        image: { type: 'base64', base64: PNG_BASE64, format: 'png' },
      })
    })
  })

  describe('the mode job', () => {
    it.each(IMAGE_PATHS)('gives a job for %s, processing two times, then the picture', async (path) => {
      const running = await start(KEY, 'same', { job: 2 })
      const response = await postTo(running, path)
      expect(response.status).toBe(202)
      const json = (await response.json()) as { background_job_id: string }
      expect(json).toEqual({ background_job_id: expect.any(String) as unknown })
      const reads: unknown[] = []
      for (let index = 0; index < 3; index++) {
        const read = await readJob(running, json.background_job_id)
        expect(read.status).toBe(200)
        reads.push(await read.json())
      }
      expect(reads).toEqual([
        { status: 'processing' },
        { status: 'processing' },
        { status: 'completed', usage: USAGE, last_response: { images: [JOB_IMAGE] } },
      ])
      expect(running.requests().map((entry) => [entry.method, entry.path, entry.status])).toEqual([
        ['POST', path, 202],
        ...Array.from({ length: 3 }, () => ['GET', `/v2/background-jobs/${json.background_job_id}`, 200]),
      ])
    })

    it('completes at the first read with 0, and gives the picture again at a later read', async () => {
      const running = await start(KEY, 'same', { job: 0 })
      const id = await jobIdOf(await postTo(running, FAKE_IMAGE_PATH))
      for (let index = 0; index < 2; index++) {
        expect(await (await readJob(running, id)).json()).toMatchObject({
          status: 'completed',
          last_response: { images: [JOB_IMAGE] },
        })
      }
    })

    it('keeps the picture and the count of each job', async () => {
      const running = await start(KEY, 'sequence', { job: 1 })
      const first = await jobIdOf(await postTo(running, FAKE_IMAGE_PATH))
      const second = await jobIdOf(await postTo(running, GENERATE_PATH))
      expect(second).not.toBe(first)
      const picture = async (id: string) => {
        const json = (await (await readJob(running, id)).json()) as {
          last_response?: { images: { base64: string }[] }
        }
        return json.last_response?.images[0]?.base64
      }
      expect(await picture(second)).toBeUndefined()
      expect(await picture(first)).toBeUndefined()
      expect(await picture(first)).toBe(Buffer.from(FAKE_PNGS[0] ?? []).toString('base64'))
      expect(await picture(second)).toBe(Buffer.from(FAKE_PNGS[1] ?? []).toString('base64'))
    })

    it('gives the number of pictures of the option pictures in one completed job', async () => {
      const running = await start(KEY, 'sequence', { job: 0, pictures: 10 })
      const id = await jobIdOf(await postTo(running, GENERATE_PATH))
      const json = (await (await readJob(running, id)).json()) as { last_response: { images: { base64: string }[] } }
      const given = json.last_response.images.map(({ base64 }) => base64)
      expect(given).toHaveLength(10)
      expect(given.slice(0, 8)).toEqual(FAKE_PNGS.map((png) => Buffer.from(png).toString('base64')))
      expect(given[8]).toBe(given[0])
    })

    it.each([false, true])(
      'gives the completed picture as plain base64 with no format, with plain %s',
      async (plain) => {
        const running = await start(KEY, 'same', { job: 0, plain })
        const id = await jobIdOf(await postTo(running, FAKE_IMAGE_PATH))
        const json = (await (await readJob(running, id)).json()) as { image?: unknown; last_response: unknown }
        expect(json.last_response).toEqual({ images: [JOB_IMAGE] })
        expect(json.image).toBeUndefined()
      },
    )

    it('needs the key for a read, knows no other job, and permits only GET', async () => {
      const running = await start(KEY, 'same', { job: 0 })
      const id = await jobIdOf(await postTo(running, FAKE_IMAGE_PATH))
      expect((await readJob(running, id, OTHER_KEY)).status).toBe(401)
      const unknown = await readJob(running, 'no-such-job')
      expect(unknown.status).toBe(404)
      expect(await unknown.json()).toEqual({ detail: 'Not Found' })
      expect((await postTo(running, `/v2/background-jobs/${id}`)).status).toBe(405)
    })
  })

  describe('the animate and tileset endpoints', () => {
    const FIRST_FRAME = { type: 'base64', base64: PNG_BASE64, format: 'png' }
    const ANIMATE = { first_frame: FIRST_FRAME, action: 'walks. A loop of 4 frames.', frame_count: 4 }
    const TILESET = { lower_description: 'grass', upper_description: 'sand', tile_size: { width: 32, height: 32 } }
    const BIT = { NW: 8, NE: 4, SW: 2, SE: 1 } as const

    interface Tile {
      id: string
      name: string
      corners: Record<keyof typeof BIT, 'lower' | 'upper'>
      image: { type: string; base64: string; format: string }
    }
    interface TilesetRead {
      tileset: { total_tiles: number; tile_size: unknown; tiles: Tile[] }
      metadata: unknown
    }

    const readTileset = (target: FakeImageService, id: string, key = KEY) =>
      within(
        fetch(`${target.url}${FAKE_TILESETS_PATH}/${id}`, { headers: { authorization: `Bearer ${key}` } }),
        'the tileset read',
      )

    const startTileset = async (options: Partial<FakeImageServiceOptions> = {}) => {
      const running = await start(KEY, 'same', options)
      const answer = (await (await postTo(running, FAKE_TILESET_PATH, TILESET)).json()) as {
        background_job_id: string
        tileset_id: string
      }
      return { running, ...answer }
    }

    const indexOf = (corners: Tile['corners']) =>
      (Object.keys(BIT) as (keyof typeof BIT)[]).reduce(
        (sum, name) => sum + (corners[name] === 'upper' ? BIT[name] : 0),
        0,
      )

    it('exports the paths', () => {
      expect([FAKE_ANIMATE_PATH, FAKE_TILESET_PATH, FAKE_TILESETS_PATH]).toEqual([
        '/v2/animate-with-text-v3',
        '/v2/create-tileset',
        '/v2/tilesets',
      ])
    })

    it('answers an animate request with 202 and a job, processing for the first reads, then 4 pictures', async () => {
      const running = await start(KEY, 'sequence', { job: 2 })
      const response = await postTo(running, FAKE_ANIMATE_PATH, ANIMATE)
      expect(response.status).toBe(202)
      const json = (await response.json()) as { background_job_id: string }
      expect(json).toEqual({ background_job_id: expect.any(String) as unknown })
      const reads = []
      for (let index = 0; index < 3; index++) {
        reads.push(await (await readJob(running, json.background_job_id)).json())
      }
      expect(reads.slice(0, 2)).toEqual([{ status: 'processing' }, { status: 'processing' }])
      const done = reads[2] as { status: string; usage: unknown; last_response: { images: { base64: string }[] } }
      expect(done.status).toBe('completed')
      expect(done.usage).toEqual(USAGE)
      expect(done.last_response.images.map(({ base64 }) => base64)).toEqual(
        FAKE_PNGS.slice(0, 4).map((png) => Buffer.from(png).toString('base64')),
      )
    })

    it('gives the number of the option frames in a completed animate job', async () => {
      const running = await start(KEY, 'same', { frames: 6 })
      const id = await jobIdOf(await postTo(running, FAKE_ANIMATE_PATH, ANIMATE))
      const json = (await (await readJob(running, id)).json()) as { last_response: { images: unknown[] } }
      expect(json.last_response.images).toHaveLength(6)
    })

    it('answers a tileset request with 202, a job, and a tileset id', async () => {
      const running = await start(KEY, 'same', { job: 1 })
      const response = await postTo(running, FAKE_TILESET_PATH, TILESET)
      expect(response.status).toBe(202)
      const json = (await response.json()) as { background_job_id: string; tileset_id: string }
      expect(json).toEqual({
        background_job_id: expect.any(String) as unknown,
        tileset_id: expect.any(String) as unknown,
      })
      expect(await (await readJob(running, json.background_job_id)).json()).toEqual({ status: 'processing' })
      expect(await (await readJob(running, json.background_job_id)).json()).toMatchObject({ status: 'completed' })
    })

    it('gives the 16 patterns in index order with their corners', async () => {
      const { running, tileset_id: id } = await startTileset()
      const read = await readTileset(running, id)
      expect(read.status).toBe(200)
      const json = (await read.json()) as TilesetRead
      expect(json.tileset.total_tiles).toBe(16)
      expect(json.tileset.tile_size).toEqual({ width: 32, height: 32 })
      expect(json.metadata).toEqual({})
      expect(json.tileset.tiles.map((tile) => indexOf(tile.corners))).toEqual(Array.from({ length: 16 }, (_, i) => i))
      expect(json.tileset.tiles[0]?.corners).toEqual({ NW: 'lower', NE: 'lower', SW: 'lower', SE: 'lower' })
      expect(json.tileset.tiles[15]?.corners).toEqual({ NW: 'upper', NE: 'upper', SW: 'upper', SE: 'upper' })
      expect(json.tileset.tiles[2]?.corners).toEqual({ NW: 'lower', NE: 'lower', SW: 'upper', SE: 'lower' })
      expect(json.tileset.tiles[1]?.image).toEqual({ type: 'base64', base64: PNG_BASE64, format: 'png' })
      expect(new Set(json.tileset.tiles.map((tile) => tile.id)).size).toBe(16)
    })

    it('uses the next file of images for each tile', async () => {
      const running = await start(KEY, 'sequence')
      const { tileset_id: id } = (await (await postTo(running, FAKE_TILESET_PATH, TILESET)).json()) as {
        tileset_id: string
      }
      const json = (await (await readTileset(running, id)).json()) as TilesetRead
      expect(json.tileset.tiles.map((tile) => tile.image.base64).slice(0, 9)).toEqual(
        [...FAKE_PNGS, FAKE_PNGS[0] ?? new Uint8Array()].map((png) => Buffer.from(png).toString('base64')),
      )
    })

    it('leaves out the pattern of dropTile', async () => {
      const { running, tileset_id: id } = await startTileset({ dropTile: 6 })
      const json = (await (await readTileset(running, id)).json()) as TilesetRead
      expect(json.tileset.total_tiles).toBe(15)
      const indexes = json.tileset.tiles.map((tile) => indexOf(tile.corners))
      expect(indexes).toEqual([0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    })

    it('ends each animate and tileset job as failed with jobEnd failed', async () => {
      const running = await start(KEY, 'same', { jobEnd: 'failed' })
      for (const [path, body] of [
        [FAKE_ANIMATE_PATH, ANIMATE],
        [FAKE_TILESET_PATH, TILESET],
      ] as const) {
        const id = await jobIdOf(await postTo(running, path, body))
        expect(await (await readJob(running, id)).json()).toMatchObject({ status: 'failed' })
      }
    })

    it('does not change a job of an image request with jobEnd failed', async () => {
      const running = await start(KEY, 'same', { job: 0, jobEnd: 'failed' })
      const id = await jobIdOf(await postTo(running, FAKE_IMAGE_PATH))
      expect(await (await readJob(running, id)).json()).toMatchObject({ status: 'completed' })
    })

    it('gives 422 for an animate body with no action or no first frame', async () => {
      const running = await start()
      const noAction = await postTo(running, FAKE_ANIMATE_PATH, { first_frame: FIRST_FRAME })
      expect(noAction.status).toBe(422)
      expect(await noAction.json()).toEqual({
        detail: [{ loc: ['body', 'action'], msg: 'Field required', type: 'missing' }],
      })
      const noFrame = await postTo(running, FAKE_ANIMATE_PATH, { action: 'walks', first_frame: { type: 'base64' } })
      expect(noFrame.status).toBe(422)
      expect(await noFrame.json()).toEqual({
        detail: [{ loc: ['body', 'first_frame', 'base64'], msg: 'Field required', type: 'missing' }],
      })
    })

    it('gives 422 for a tileset body with no upper_description or no lower_description', async () => {
      const running = await start()
      const noUpper = await postTo(running, FAKE_TILESET_PATH, { lower_description: 'grass' })
      expect(noUpper.status).toBe(422)
      expect(await noUpper.json()).toEqual({
        detail: [{ loc: ['body', 'upper_description'], msg: 'Field required', type: 'missing' }],
      })
      const noLower = await postTo(running, FAKE_TILESET_PATH, { upper_description: 'sand' })
      expect(noLower.status).toBe(422)
      expect(running.requests().map((entry) => entry.status)).toEqual([422, 422])
    })

    it('gives 401 before 422, and 422 for a body that is not JSON', async () => {
      const running = await start()
      expect((await postTo(running, FAKE_ANIMATE_PATH, {}, OTHER_KEY)).status).toBe(401)
      expect((await postTo(running, FAKE_TILESET_PATH, 'not json')).status).toBe(422)
    })

    it('gives 404 for a tileset that does not exist, 401 with a wrong key, and 405 for a POST', async () => {
      const { running, tileset_id: id } = await startTileset()
      const unknown = await readTileset(running, 'no-such-tileset')
      expect(unknown.status).toBe(404)
      expect(await unknown.json()).toEqual({ detail: 'Not Found' })
      expect((await readTileset(running, id, OTHER_KEY)).status).toBe(401)
      expect((await postTo(running, `${FAKE_TILESETS_PATH}/${id}`)).status).toBe(405)
    })

    it('logs each request and read with the body and no key', async () => {
      const { running, background_job_id: jobId, tileset_id: id } = await startTileset()
      await readJob(running, jobId)
      await readTileset(running, id)
      await postTo(running, FAKE_ANIMATE_PATH, ANIMATE)
      expect(
        running
          .requests()
          .map(({ seq, method, path, auth, body, status }) => ({ seq, method, path, auth, body, status })),
      ).toEqual([
        { seq: 1, method: 'POST', path: FAKE_TILESET_PATH, auth: 'ok', body: TILESET, status: 202 },
        { seq: 2, method: 'GET', path: `/v2/background-jobs/${jobId}`, auth: 'ok', body: '', status: 200 },
        { seq: 3, method: 'GET', path: `${FAKE_TILESETS_PATH}/${id}`, auth: 'ok', body: '', status: 200 },
        { seq: 4, method: 'POST', path: FAKE_ANIMATE_PATH, auth: 'ok', body: ANIMATE, status: 202 },
      ])
      expect(JSON.stringify(running.requests())).not.toContain(KEY)
    })

    it('counts a tileset read as a request for failAt and failNext', async () => {
      const { running, tileset_id: id } = await startTileset({ failAt: 2 })
      expect((await readTileset(running, id)).status).toBe(500)
      running.failNext(503, { detail: 'busy' })
      expect((await readTileset(running, id)).status).toBe(503)
      expect((await readTileset(running, id)).status).toBe(200)
    })
  })

  describe('the mode fail-at', () => {
    it('gives 500 with no detail to the third request only', async () => {
      const running = await start(KEY, 'sequence', { failAt: 3 })
      const statuses: number[] = []
      for (const path of [FAKE_IMAGE_PATH, GENERATE_PATH]) {
        statuses.push((await postTo(running, path)).status)
      }
      const third = await postTo(running, EDIT_PATH)
      statuses.push(third.status)
      expect(await third.json()).toEqual({})
      // the failed request uses no picture
      expect(await imageOf(await postTo(running, FAKE_IMAGE_PATH))).toEqual(FAKE_PNGS[2])
      expect(statuses).toEqual([200, 200, 500])
      expect(running.requests().map((entry) => entry.status)).toEqual([200, 200, 500, 200])
    })

    it('counts a job read as a request', async () => {
      const running = await start(KEY, 'same', { job: 0, failAt: 2 })
      const id = await jobIdOf(await postTo(running, FAKE_IMAGE_PATH))
      expect((await readJob(running, id)).status).toBe(500)
      expect((await readJob(running, id)).status).toBe(200)
    })
  })

  describe('the mode hold', () => {
    it('holds each request from the start until release', async () => {
      const running = await start(KEY, 'same', { hold: true })
      const arrived = running.nextRequest()
      const pending = postTo(running, GENERATE_PATH)
      expect((await within(arrived, 'nextRequest')).status).toBeNull()
      expect(running.requests()[0]?.status).toBeNull()
      running.release()
      expect((await pending).status).toBe(200)
    })

    it('lets one request through with release then hold', async () => {
      const running = await start(KEY, 'same', { hold: true })
      const firstArrived = running.nextRequest()
      const first = postTo(running, FAKE_IMAGE_PATH)
      await within(firstArrived, 'the first arrival')
      expect(running.requests()[0]?.status).toBeNull()
      running.release()
      running.hold()
      expect((await first).status).toBe(200)
      const secondArrived = running.nextRequest()
      const second = postTo(running, FAKE_IMAGE_PATH)
      await within(secondArrived, 'the second arrival')
      expect(running.requests()[1]?.status).toBeNull()
      running.release()
      expect((await second).status).toBe(200)
    })
  })
})
