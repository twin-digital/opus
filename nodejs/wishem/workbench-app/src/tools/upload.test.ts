// The waits: each test ends in less than 100 ms. The test of the limit waits for its own limit of 20 ms.
import { describe, expect, it, vi } from 'vitest'
import { fileProblem, MAX_IMPORT_BYTES, uploadFile } from './upload.js'

const HASH = `sha256-${'a'.repeat(64)}`
const png = (name = 'ring.png', type = 'image/png') => new File([new Uint8Array([1, 2, 3])], name, { type })

interface Call {
  url: string
  init: RequestInit
}

/**
 * A `fetch` of the test that records its call and gives `answer`.
 */
const fakeFetch = (answer: (init: RequestInit) => Promise<Response>) => {
  const calls: Call[] = []
  const fetch = (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({
      url:
        typeof url === 'string' ? url
        : url instanceof URL ? url.href
        : url.url,
      init,
    })
    return answer(init)
  }
  return { fetch, calls }
}
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

/**
 * A `fetch` that rejects when its signal aborts.
 */
const hung = () =>
  fakeFetch(
    (init) =>
      new Promise<Response>((_resolve, reject) => {
        const fail = () => {
          reject(new DOMException('aborted', 'AbortError'))
        }
        if (init.signal?.aborted) {
          fail()
        }
        init.signal?.addEventListener('abort', fail)
      }),
  )

describe('uploadFile', () => {
  it('posts the file as image/png and gives the hash', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { hash: HASH, entry: {} }))
    const file = png()
    expect(await uploadFile(file, 'image/png', { fetch })).toEqual({ ok: true, hash: HASH })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('/import?name=ring.png')
    expect(calls[0]?.init.method).toBe('POST')
    expect(new Headers(calls[0]?.init.headers).get('Content-Type')).toBe('image/png')
    expect(calls[0]?.init.body).toBe(file)
  })

  it.each(['image/png', 'image/jpeg', 'image/webp', 'audio/ogg', 'audio/mpeg', 'audio/wav'] as const)(
    'sets the header %s from the media type, not from the type of the file',
    async (mediaType) => {
      const { fetch, calls } = fakeFetch(() => json(200, { hash: HASH }))
      await uploadFile(png('ring.png', 'application/octet-stream'), mediaType, { fetch })
      expect(new Headers(calls[0]?.init.headers).get('Content-Type')).toBe(mediaType)
    },
  )

  it('encodes a name with a space, &, #, %, and a lone surrogate', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { hash: HASH }))
    await uploadFile(png('a b&c#d%e.png'), 'image/png', { fetch })
    await uploadFile(png('x\uD800y.png'), 'image/png', { fetch })
    expect(calls[0]?.url).toBe('/import?name=a%20b%26c%23d%25e.png')
    expect(calls[1]?.url).toBe('/import?name=x%EF%BF%BDy.png')
  })

  it.each([
    [415, 'The file is not a PNG, JPEG, WebP, OGG, MP3, or WAV file of its type, or the image is too large.'],
    [413, 'The file has more than 32 MiB.'],
    [400, 'The file name cannot be used.'],
    [408, 'The upload took too long. Try again.'],
    [429, 'The workbench imports other files. Try again.'],
    [503, 'The workbench does not run. Start it, and try again.'],
    [500, 'The workbench did not import the file.'],
    [403, 'The workbench did not import the file.'],
  ])('gives the text of the status %i', async (status, text) => {
    const { fetch } = fakeFetch(() => json(status, { error: 'x' }))
    expect(await uploadFile(png(), 'image/png', { fetch })).toEqual({ ok: false, text })
  })

  it.each([
    ['a hash that is not correct', () => json(200, { hash: 'sha256-1' })],
    ['no hash', () => json(200, {})],
    ['null', () => json(200, null)],
    ['no JSON', () => Promise.resolve(new Response('<html>', { status: 200 }))],
  ])('refuses an answer 200 with %s', async (_name, answer) => {
    const { fetch } = fakeFetch(answer)
    expect(await uploadFile(png(), 'image/png', { fetch })).toEqual({
      ok: false,
      text: 'The workbench did not import the file.',
    })
  })

  it('does not reject when fetch rejects', async () => {
    const { fetch } = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await uploadFile(png(), 'image/png', { fetch })).toEqual({
      ok: false,
      text: 'The connection to the workbench ended. Try again.',
    })
  })

  it('gives the text of the limit when the answer is late', async () => {
    const { fetch } = hung()
    expect(await uploadFile(png(), 'image/png', { fetch, timeoutMs: 20 })).toEqual({
      ok: false,
      text: 'The upload took too long. Try again.',
    })
  })

  it('sets the limit of 60 s when the caller gives none', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout')
    try {
      const { fetch } = fakeFetch(() => Promise.resolve(json(200, { hash: HASH })))
      await uploadFile(png(), 'image/png', { fetch })
      expect(spy).toHaveBeenCalledExactlyOnceWith(60_000)
    } finally {
      spy.mockRestore()
    }
  })

  it('ends the request with the signal of the caller', async () => {
    const { fetch, calls } = hung()
    const end = new AbortController()
    const result = uploadFile(png(), 'image/png', { fetch, signal: end.signal })
    end.abort()
    expect(await result).toEqual({ ok: false, text: 'The connection to the workbench ended. Try again.' })
    expect(calls[0]?.init.signal?.aborted).toBe(true)
  })

  it('gives a result for a signal that is already aborted', async () => {
    const { fetch } = hung()
    const result = await uploadFile(png(), 'image/png', { fetch, signal: AbortSignal.abort() })
    expect(result).toEqual({ ok: false, text: 'The connection to the workbench ended. Try again.' })
  })
})

describe('fileProblem', () => {
  it('gives no text for a file with bytes', () => {
    expect(fileProblem(png())).toBeUndefined()
    expect(fileProblem(new File([new Uint8Array(1)], 'a.png', { type: 'image/png' }))).toBeUndefined()
  })

  it('checks no type', () => {
    expect(fileProblem(png('notes.txt', 'text/plain'))).toBeUndefined()
    expect(fileProblem(png('no-type.png', ''))).toBeUndefined()
    expect(fileProblem(png('a.jpg', 'image/jpeg'))).toBeUndefined()
  })

  it('refuses an empty file', () => {
    expect(fileProblem(new File([], 'a.png', { type: 'image/png' }))).toBe('The file is empty.')
  })

  it('refuses a file of more than 32 MiB, and accepts one of 32 MiB', () => {
    const size = (bytes: number) => ({ name: 'big.png', type: 'image/png', size: bytes }) as File
    expect(MAX_IMPORT_BYTES).toBe(33_554_432)
    expect(fileProblem(size(MAX_IMPORT_BYTES))).toBeUndefined()
    expect(fileProblem(size(MAX_IMPORT_BYTES + 1))).toBe('The file has more than 32 MiB.')
  })
})
