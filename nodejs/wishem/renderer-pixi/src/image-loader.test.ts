import { describe, expect, it, vi } from 'vitest'
import { createImageLoader, SvgImageError } from './image-loader.js'

const URL_1 = 'http://127.0.0.1:4770/bytes/h1'

interface FakeBitmap {
  width: number
  height: number
  close: ReturnType<typeof vi.fn>
}

const bitmap = (width = 2, height = 2): FakeBitmap => ({ width, height, close: vi.fn() })
const asBitmap = (value: FakeBitmap): ImageBitmap => value as unknown as ImageBitmap

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

interface Stream {
  body: ReadableStream<Uint8Array>
  pulls: () => number
  cancels: () => number
}

/**
 * A stream that gives one chunk for each pull, and nothing before the first read.
 */
const streamOf = (chunks: Uint8Array[], onPull?: () => Promise<void>): Stream => {
  let pulls = 0
  let cancels = 0
  let next = 0
  const body = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        pulls += 1
        if (onPull) {
          await onPull()
        }
        const chunk = chunks.at(next++)
        if (chunk) {
          controller.enqueue(chunk)
        } else {
          controller.close()
        }
      },
      cancel() {
        cancels += 1
      },
    },
    { highWaterMark: 0 },
  )
  return { body, pulls: () => pulls, cancels: () => cancels }
}

const bytes = (length: number): Uint8Array => new Uint8Array(length).fill(7)

const respond = (stream: Stream, headers: Record<string, string>, status = 200): Response =>
  new Response(stream.body, { status, headers })

const png = { 'content-type': 'image/png' }

const setup = (
  options: {
    decode?: (blob: Blob) => Promise<ImageBitmap>
    limits?: { bytes?: number; side?: number; ms?: number }
  } = {},
) => {
  const decoded = bitmap()
  const decode = vi.fn(options.decode ?? (() => Promise.resolve(asBitmap(decoded))))
  const fetchFn = vi.fn<typeof fetch>()
  const load = createImageLoader({
    fetch: fetchFn,
    createImageBitmap: decode,
    limits: { bytes: 10, ...options.limits },
  })
  return { load, fetchFn, decode, decoded }
}

const expectRequest = (fetchFn: ReturnType<typeof vi.fn<typeof fetch>>) => {
  expect(fetchFn).toHaveBeenCalledTimes(1)
  const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit]
  expect(url).toBe(URL_1)
  expect(init.credentials).toBe('omit')
  expect(init.signal).toBeInstanceOf(AbortSignal)
}

describe('createImageLoader', () => {
  it('gives the bitmap of a PNG and sends a request with no credentials', async () => {
    const { load, fetchFn, decode, decoded } = setup()
    const stream = streamOf([bytes(4), bytes(4)])
    fetchFn.mockResolvedValue(respond(stream, { ...png, 'content-length': '8' }))
    const result = await load(URL_1, new AbortController().signal)
    expect(result).toBe(decoded)
    expectRequest(fetchFn)
    const [blob] = decode.mock.calls[0]
    expect(blob.size).toBe(8)
    expect(blob.type).toBe('image/png')
    expect(decoded.close).not.toHaveBeenCalled()
  })

  it('rejects a status that is not 2xx, with the status in the message', async () => {
    const { load, fetchFn, decode } = setup()
    const stream = streamOf([bytes(4)])
    fetchFn.mockResolvedValue(respond(stream, png, 404))
    await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/404/)
    expectRequest(fetchFn)
    expect(decode).not.toHaveBeenCalled()
    expect(stream.pulls()).toBe(0)
  })

  it.each([
    ['no media type', {}],
    ['text/html', { 'content-type': 'text/html' }],
  ])('rejects %s, cancels the body, and gives the bytes to no decoder', async (_name, headers) => {
    const { load, fetchFn, decode } = setup()
    const stream = streamOf([bytes(4)])
    fetchFn.mockResolvedValue(respond(stream, headers))
    await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/not an image/)
    expectRequest(fetchFn)
    expect(decode).not.toHaveBeenCalled()
    expect(stream.cancels()).toBe(1)
    expect(stream.pulls()).toBe(0)
  })

  it('accepts a media type with upper case letters and parameters', async () => {
    const { load, fetchFn, decoded } = setup()
    fetchFn.mockResolvedValue(respond(streamOf([bytes(4)]), { 'content-type': 'IMAGE/PNG; a=b' }))
    await expect(load(URL_1, new AbortController().signal)).resolves.toBe(decoded)
    expectRequest(fetchFn)
  })

  it('rejects an SVG image with a SvgImageError and gives the bytes to no decoder', async () => {
    const { load, fetchFn, decode } = setup()
    const stream = streamOf([bytes(4)])
    fetchFn.mockResolvedValue(respond(stream, { 'content-type': 'image/svg+xml; charset=utf-8' }))
    const error: unknown = await load(URL_1, new AbortController().signal).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(SvgImageError)
    expect((error as Error).message).toContain('PixiJS cannot draw an SVG image')
    expect((error as Error).message).toContain('React')
    expectRequest(fetchFn)
    expect(decode).not.toHaveBeenCalled()
    expect(stream.cancels()).toBe(1)
    expect(stream.pulls()).toBe(0)
  })

  it('rejects a Content-Length above the limit with no read of the body', async () => {
    const { load, fetchFn, decode } = setup()
    const stream = streamOf([bytes(4)])
    fetchFn.mockResolvedValue(respond(stream, { ...png, 'content-length': '11' }))
    await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/above 10 bytes/)
    expectRequest(fetchFn)
    expect(stream.pulls()).toBe(0)
    expect(stream.cancels()).toBe(1)
    expect(decode).not.toHaveBeenCalled()
  })

  it.each(['abc', '-5', '3', '1.5'])(
    'stops at the first chunk above the limit when Content-Length is %s',
    async (length) => {
      const { load, fetchFn, decode } = setup()
      const stream = streamOf([bytes(6), bytes(6), bytes(6)])
      let signal: AbortSignal | undefined
      fetchFn.mockImplementation((_url, init) => {
        signal = init?.signal ?? undefined
        return Promise.resolve(respond(stream, { ...png, 'content-length': length }))
      })
      await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/above 10 bytes/)
      expectRequest(fetchFn)
      expect(stream.pulls()).toBe(2)
      expect(stream.cancels()).toBe(1)
      expect(signal?.aborted).toBe(true)
      expect(decode).not.toHaveBeenCalled()
    },
  )

  it('accepts a body of exactly the limit', async () => {
    const { load, fetchFn, decode, decoded } = setup()
    fetchFn.mockResolvedValue(respond(streamOf([bytes(5), bytes(5)]), { ...png, 'content-length': '10' }))
    await expect(load(URL_1, new AbortController().signal)).resolves.toBe(decoded)
    expectRequest(fetchFn)
    expect(decode.mock.calls[0]?.[0].size).toBe(10)
  })

  it('rejects when the decoder rejects, with the reason in the message', async () => {
    const { load, fetchFn } = setup({ decode: () => Promise.reject(new Error('bad data')) })
    fetchFn.mockResolvedValue(respond(streamOf([bytes(4)]), png))
    await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/cannot decode.*bad data/)
    expectRequest(fetchFn)
  })

  it.each([
    [0, 5, false],
    [5, 0, false],
    [1, 1, true],
    [4096, 4096, true],
    [4097, 1, false],
    [1, 4097, false],
  ])('checks the decoded size %i by %i', async (width, height, ok) => {
    const wrong = bitmap(width, height)
    const { load, fetchFn } = setup({ decode: () => Promise.resolve(asBitmap(wrong)) })
    fetchFn.mockResolvedValue(respond(streamOf([bytes(4)]), png))
    const result = load(URL_1, new AbortController().signal)
    if (ok) {
      await expect(result).resolves.toBe(wrong)
      expect(wrong.close).not.toHaveBeenCalled()
    } else {
      await expect(result).rejects.toThrow(/side/)
      expect(wrong.close).toHaveBeenCalledTimes(1)
    }
    expectRequest(fetchFn)
  })

  it('uses the side limit of the options', async () => {
    const wrong = bitmap(5, 5)
    const { load, fetchFn } = setup({ decode: () => Promise.resolve(asBitmap(wrong)), limits: { side: 4 } })
    fetchFn.mockResolvedValue(respond(streamOf([bytes(4)]), png))
    await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/1 to 4/)
    expectRequest(fetchFn)
    expect(wrong.close).toHaveBeenCalledTimes(1)
  })

  describe('the time limit', () => {
    it('ends a request that does not answer', async () => {
      const { load, fetchFn, decode } = setup({ limits: { ms: 30 } })
      const held = deferred<Response>()
      let signal: AbortSignal | undefined
      fetchFn.mockImplementation((_url, init) => {
        signal = init?.signal ?? undefined
        return held.promise
      })
      await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/30 ms/)
      expectRequest(fetchFn)
      expect(signal?.aborted).toBe(true)
      expect(decode).not.toHaveBeenCalled()
    })

    it('ends a body that does not arrive', async () => {
      const { load, fetchFn, decode } = setup({ limits: { ms: 30 } })
      const held = deferred<undefined>()
      const stream = streamOf([bytes(4)], () => held.promise)
      let signal: AbortSignal | undefined
      fetchFn.mockImplementation((_url, init) => {
        signal = init?.signal ?? undefined
        return Promise.resolve(respond(stream, png))
      })
      await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/30 ms/)
      expectRequest(fetchFn)
      expect(signal?.aborted).toBe(true)
      expect(decode).not.toHaveBeenCalled()
      held.resolve(undefined)
    })

    it('ends a decode that does not finish, and closes the late bitmap', async () => {
      const late = bitmap()
      const closed = deferred<undefined>()
      late.close.mockImplementation(() => {
        closed.resolve(undefined)
      })
      const held = deferred<ImageBitmap>()
      const { load, fetchFn, decode } = setup({ decode: () => held.promise, limits: { ms: 30 } })
      fetchFn.mockResolvedValue(respond(streamOf([bytes(4)]), png))
      await expect(load(URL_1, new AbortController().signal)).rejects.toThrow(/30 ms/)
      expectRequest(fetchFn)
      expect(decode).toHaveBeenCalledTimes(1)
      expect(late.close).not.toHaveBeenCalled()
      held.resolve(asBitmap(late))
      await closed.promise
      expect(late.close).toHaveBeenCalledTimes(1)
    })
  })

  describe('an abort', () => {
    it('before the start sends no request', async () => {
      const { load, fetchFn } = setup()
      const controller = new AbortController()
      controller.abort()
      await expect(load(URL_1, controller.signal)).rejects.toThrow(/aborted/)
      expect(fetchFn).not.toHaveBeenCalled()
    })

    it('in the request ends the load and aborts the signal of the request', async () => {
      const { load, fetchFn, decode } = setup()
      const requested = deferred<AbortSignal>()
      fetchFn.mockImplementation((_url, init) => {
        requested.resolve(init?.signal as AbortSignal)
        return deferred<Response>().promise
      })
      const controller = new AbortController()
      const result = load(URL_1, controller.signal)
      const signal = await requested.promise
      expect(signal.aborted).toBe(false)
      controller.abort()
      await expect(result).rejects.toThrow(/aborted/)
      expectRequest(fetchFn)
      expect(signal.aborted).toBe(true)
      expect(decode).not.toHaveBeenCalled()
    })

    it('in the body ends the load and cancels the body', async () => {
      const { load, fetchFn, decode } = setup()
      const reading = deferred<undefined>()
      const held = deferred<undefined>()
      const stream = streamOf([bytes(4)], () => {
        reading.resolve(undefined)
        return held.promise
      })
      let signal: AbortSignal | undefined
      fetchFn.mockImplementation((_url, init) => {
        signal = init?.signal ?? undefined
        return Promise.resolve(respond(stream, png))
      })
      const controller = new AbortController()
      const result = load(URL_1, controller.signal)
      await reading.promise
      controller.abort()
      await expect(result).rejects.toThrow(/aborted/)
      expectRequest(fetchFn)
      expect(signal?.aborted).toBe(true)
      expect(decode).not.toHaveBeenCalled()
      held.resolve(undefined)
    })

    it('in the decode ends the load and closes the late bitmap', async () => {
      const late = bitmap()
      const closed = deferred<undefined>()
      late.close.mockImplementation(() => {
        closed.resolve(undefined)
      })
      const held = deferred<ImageBitmap>()
      const decoding = deferred<undefined>()
      const { load, fetchFn, decode } = setup({
        decode: () => {
          decoding.resolve(undefined)
          return held.promise
        },
      })
      fetchFn.mockResolvedValue(respond(streamOf([bytes(4)]), png))
      const controller = new AbortController()
      const result = load(URL_1, controller.signal)
      await decoding.promise
      controller.abort()
      await expect(result).rejects.toThrow(/aborted/)
      expectRequest(fetchFn)
      expect(decode).toHaveBeenCalledTimes(1)
      held.resolve(asBitmap(late))
      await closed.promise
      expect(late.close).toHaveBeenCalledTimes(1)
    })
  })
})
