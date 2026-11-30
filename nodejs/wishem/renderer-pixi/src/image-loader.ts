/**
 * The limits of one load.
 */
export interface ImageLimits {
  /**
   * The most bytes of the body.
   */
  bytes: number
  /**
   * The most pixels of one side of the decoded image.
   */
  side: number
  /**
   * The most milliseconds for the request, the body, and the decode together.
   */
  ms: number
}

export interface ImageLoaderOptions {
  fetch?: typeof fetch
  createImageBitmap?: (blob: Blob) => Promise<ImageBitmap>
  limits?: Partial<ImageLimits>
}

/**
 * Rejects with an Error whose message is the reason.
 * Closes a bitmap that it does not give.
 */
export type ImageLoader = (url: string, signal: AbortSignal) => Promise<ImageBitmap>

/**
 * The image has the media type `image/svg+xml`, which PixiJS cannot draw.
 */
export class SvgImageError extends Error {
  constructor() {
    super('PixiJS cannot draw an SVG image; the React renderer can')
    this.name = 'SvgImageError'
  }
}

const DEFAULT_LIMITS: ImageLimits = { bytes: 33_554_432, side: 4096, ms: 30_000 }

const noop = (): void => undefined

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * The media type without parameters, in lower case.
 */
const mediaTypeOf = (response: Response): string =>
  (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''

/**
 * The value of a `Content-Length` that is a whole number. Other values give `undefined`.
 */
const declaredLength = (response: Response): number | undefined => {
  const value = response.headers.get('content-length')
  return value !== null && /^\d+$/.test(value) ? Number(value) : undefined
}

const joinChunks = (chunks: Uint8Array[], total: number): Uint8Array<ArrayBuffer> => {
  const joined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    joined.set(chunk, offset)
    offset += chunk.length
  }
  return joined
}

/**
 * Makes a loader that fetches the bytes of an image and decodes them.
 * The loader checks the status, the media type, the size, the decoded side, and the time of each load.
 */
export const createImageLoader = (options: ImageLoaderOptions = {}): ImageLoader => {
  const doFetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const decode = options.createImageBitmap ?? ((blob) => globalThis.createImageBitmap(blob))
  const limits: ImageLimits = { ...DEFAULT_LIMITS, ...options.limits }

  return async (url, signal) => {
    if (signal.aborted) {
      throw new Error('the load was aborted')
    }

    const request = new AbortController()
    let reason: Error | undefined
    const stop = (error: Error): void => {
      if (reason) {
        return
      }
      reason = error
      request.abort(error)
    }
    const aborted = new Promise<never>((_resolve, reject) => {
      request.signal.addEventListener('abort', () => {
        reject(reason ?? new Error('the load was aborted'))
      })
    })
    aborted.catch(noop)
    const guard = <T>(promise: Promise<T>): Promise<T> => Promise.race([promise, aborted])

    const onAbort = (): void => {
      stop(new Error('the load was aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => {
      stop(new Error(`the load took more than ${String(limits.ms)} ms`))
    }, limits.ms)

    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
    try {
      const response = await guard(doFetch(url, { credentials: 'omit', signal: request.signal }))

      const refuse = (message: string): never => {
        void response.body?.cancel().catch(noop)
        throw new Error(message)
      }
      if (!response.ok) {
        refuse(`the server answered with the status ${String(response.status)}`)
      }
      const mediaType = mediaTypeOf(response)
      if (!mediaType.startsWith('image/')) {
        refuse(`the media type "${mediaType}" is not an image`)
      }
      if (mediaType === 'image/svg+xml') {
        void response.body?.cancel().catch(noop)
        throw new SvgImageError()
      }
      const length = declaredLength(response)
      if (length !== undefined && length > limits.bytes) {
        refuse(`the Content-Length ${String(length)} is above ${String(limits.bytes)} bytes`)
      }

      const chunks: Uint8Array[] = []
      let total = 0
      if (response.body) {
        reader = response.body.getReader()
        for (;;) {
          const { done, value } = await guard(reader.read())
          if (done) {
            break
          }
          total += value.length
          if (total > limits.bytes) {
            const tooLarge = new Error(`the body is above ${String(limits.bytes)} bytes`)
            stop(tooLarge)
            throw tooLarge
          }
          chunks.push(value)
        }
      }

      const blob = new Blob([joinChunks(chunks, total)], { type: response.headers.get('content-type') ?? '' })
      const decoding = decode(blob)
      let image: ImageBitmap
      try {
        image = await guard(decoding)
      } catch (error) {
        // A decode that ends after an abort or the time limit gives a bitmap that nobody uses.
        if (reason) {
          decoding.then((late) => {
            late.close()
          }, noop)
        }
        throw reason ? error : new Error(`the browser cannot decode the image: ${errorMessage(error)}`)
      }
      if (reason) {
        image.close()
        throw reason
      }
      const side = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= limits.side
      if (!side(image.width) || !side(image.height)) {
        image.close()
        throw new Error(
          `the image is ${String(image.width)} by ${String(image.height)} pixels; each side must be 1 to ${String(limits.side)}`,
        )
      }
      return image
    } catch (error) {
      if (reader) {
        void reader.cancel().catch(noop)
      }
      throw error
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
    }
  }
}
