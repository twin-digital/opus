// The route `POST /@wishem/pipeline-bytes` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isBytesHash } from '@thrashplay/wishem-core'
import type { StoredBytes } from '@thrashplay/wishem-host-nodejs'
import type { Plugin } from 'vite'

export const PIPELINE_BYTES_PATH = '/@wishem/pipeline-bytes'

const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const NOT_HASH = 'The hash is not correct.'
const NO_BYTES = 'No bytes for this hash.'
const NOT_TARGET = 'The target is not correct.'
const FAILED = 'The picture was not copied.'

export interface PipelineBytesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
  /**
   * The product byte storage, when the workbench has a product.
   */
  product: () => Pick<StoredBytes, 'read' | 'put' | 'ensure'> | undefined
  /**
   * The workbench byte storage.
   */
  workbench: () => Pick<StoredBytes, 'put' | 'read' | 'ensure'>
}

const answer = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  if (response.destroyed || response.headersSent) {
    return
  }
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
  response.end(JSON.stringify(body))
}

const hostOf = (origin: string): string | undefined => {
  try {
    return new URL(origin).host
  } catch {
    return undefined
  }
}

/**
 * Makes the handler of the route `POST /@wishem/pipeline-bytes?hash=<hash>`, which puts the bytes of a hash of the
 * product byte storage into the workbench byte storage. The query `ensure=1` adds the byte index entry of a hash that
 * the hidden store of a byte storage has. The query `to=product` puts the bytes of the workbench into the product
 * storage. The handler gives `false`, and does nothing, for a different
 * path. Only the exact origin and host of the page can use the route.
 */
export const createPipelineBytesRoutes =
  ({ pageOrigin, product, workbench }: PipelineBytesOptions) =>
  async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let url: URL
    try {
      url = new URL(request.url ?? '/', 'http://localhost')
    } catch {
      return false
    }
    if (url.pathname !== PIPELINE_BYTES_PATH) {
      return false
    }
    request.on('error', () => undefined)
    response.on('error', () => undefined)
    // The route reads no body.
    const refuse = (status: number, error: string, headers: Record<string, string> = {}) => {
      answer(response, status, { error }, { Connection: 'close', ...headers })
    }

    if (request.method !== 'POST') {
      refuse(405, NOT_ALLOWED, { Allow: 'POST' })
      return true
    }
    const origin = pageOrigin()
    if (request.headers.host !== hostOf(origin) || request.headers.origin !== origin) {
      refuse(403, FOREIGN)
      return true
    }
    const hash = url.searchParams.get('hash')
    if (!isBytesHash(hash)) {
      refuse(400, NOT_HASH)
      return true
    }
    const ensure = url.searchParams.get('ensure')
    const to = url.searchParams.get('to')
    if (to !== null && to !== 'product') {
      refuse(400, NOT_TARGET)
      return true
    }
    if (ensure === '1') {
      const entries = await Promise.all([workbench().ensure(hash), product()?.ensure(hash)])
      if (entries.every((entry) => entry === undefined)) {
        refuse(404, NO_BYTES)
        return true
      }
      answer(response, 200, { hash })
      return true
    }
    if (to === 'product') {
      const target = product()
      const entry = await workbench().ensure(hash)
      const bytes = target === undefined || entry === undefined ? undefined : await workbench().read(hash)
      if (target === undefined || bytes === undefined) {
        refuse(404, NO_BYTES)
        return true
      }
      const stored = await target.put(bytes, entry?.mediaType === undefined ? {} : { mediaType: entry.mediaType })
      if (!stored.ok) {
        refuse(500, stored.problems[0]?.message ?? FAILED)
        return true
      }
      answer(response, 200, { hash: stored.hash })
      return true
    }
    const data = await product()?.read(hash)
    if (data === undefined) {
      refuse(404, NO_BYTES)
      return true
    }
    const result = await workbench().put(data)
    if (!result.ok) {
      refuse(500, result.problems[0]?.message ?? FAILED)
      return true
    }
    answer(response, 200, { hash: result.hash })
    return true
  }

/**
 * A Vite plugin that answers the route `/@wishem/pipeline-bytes` in the page server.
 */
export const pipelineBytesPlugin = (options: PipelineBytesOptions): Plugin => {
  const handle = createPipelineBytesRoutes(options)
  return {
    name: 'wishem-pipeline-bytes',
    configureServer: (server) => {
      server.middlewares.use((request, response, next) => {
        handle(request, response).then(
          (handled) => {
            if (!handled) {
              next()
            }
          },
          () => {
            if (response.headersSent) {
              response.destroy()
            } else {
              answer(response, 500, { error: FAILED }, { Connection: 'close' })
            }
          },
        )
      })
    },
  }
}
