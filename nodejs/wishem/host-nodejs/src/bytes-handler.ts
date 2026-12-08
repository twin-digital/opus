import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http'
import { isBytesHash, normalizeMediaType } from '@thrashplay/wishem-core'
import type { ByteIndexPart } from '@thrashplay/wishem-core'
import { isAllowedOrigin, respondNotFound } from './link-server.js'

const PREFIX = '/bytes/'

const CACHE_FOREVER = 'public, max-age=31536000, immutable'
const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"

export interface BytesSource {
  /**
   * The entries of the byte index now.
   */
  entries(): ByteIndexPart | undefined
  read(hash: string): Promise<Uint8Array | undefined>
}

export type RequestHandler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>

/**
 * The media type of the entry of a hash, or `undefined` when the source has no correct entry.
 */
const entryMediaType = (source: BytesSource, hash: string): string | undefined => {
  const index: unknown = source.entries()
  if (typeof index !== 'object' || index === null || !Object.hasOwn(index, hash)) {
    return undefined
  }
  const entry = (index as Record<string, unknown>)[hash]
  if (typeof entry !== 'object' || entry === null) {
    return undefined
  }
  const mediaType = (entry as { mediaType?: unknown }).mediaType
  return typeof mediaType === 'string' && normalizeMediaType(mediaType) === mediaType ? mediaType : undefined
}

const respond = (
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  headers: OutgoingHttpHeaders,
  body: Uint8Array | string,
) => {
  response.writeHead(status, { ...headers, Vary: 'Origin' })
  response.end(request.method === 'HEAD' ? undefined : body)
}

const fail = (
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  error: string,
  extra: OutgoingHttpHeaders = {},
) => {
  respond(
    request,
    response,
    status,
    { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
    JSON.stringify({ error }),
  )
}

/**
 * Answers a request for `/bytes/<hash>` with the bytes of the first source that has an entry and the bytes.
 * Gives `false`, and does nothing, for a different path. The optional `path` replaces the URL of the request.
 */
export const createBytesHandler =
  (sources: readonly BytesSource[]) =>
  async (request: IncomingMessage, response: ServerResponse, path?: string): Promise<boolean> => {
    const target = (path ?? request.url ?? '/').split('?')[0] ?? '/'
    if (!target.startsWith(PREFIX)) {
      return false
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      fail(request, response, 405, 'Use GET or HEAD', { Allow: 'GET, HEAD' })
      return true
    }
    if (!isAllowedOrigin(request.headers.origin)) {
      fail(request, response, 403, 'This origin is not allowed')
      return true
    }
    let hash: string
    try {
      hash = decodeURIComponent(target.slice(PREFIX.length))
    } catch {
      hash = ''
    }
    if (!isBytesHash(hash)) {
      fail(request, response, 404, 'No bytes for this hash')
      return true
    }

    let failed = false
    for (const source of sources) {
      let found: { mediaType: string; data: Uint8Array } | undefined
      try {
        const mediaType = entryMediaType(source, hash)
        const data = mediaType === undefined ? undefined : await source.read(hash)
        found = mediaType === undefined || data === undefined ? undefined : { mediaType, data }
      } catch {
        failed = true
      }
      if (found === undefined) {
        continue
      }
      if (!response.destroyed) {
        respond(
          request,
          response,
          200,
          {
            'Content-Type': found.mediaType,
            'Content-Length': found.data.length,
            'Cache-Control': CACHE_FOREVER,
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': CSP,
            'Access-Control-Allow-Origin': '*',
          },
          found.data,
        )
      }
      return true
    }
    if (!response.destroyed) {
      if (failed) {
        fail(request, response, 503, 'The bytes cannot be read now')
      } else {
        fail(request, response, 404, 'No bytes for this hash')
      }
    }
    return true
  }

/**
 * The bytes handler, then `next`. Default of `next`: status 404.
 */
export const withBytes = (sources: readonly BytesSource[], next: RequestHandler = respondNotFound): RequestHandler => {
  const handle = createBytesHandler(sources)
  return async (request, response) => {
    if (!(await handle(request, response))) {
      await next(request, response)
    }
  }
}
