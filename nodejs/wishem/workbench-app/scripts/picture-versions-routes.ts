// The route `GET /@wishem/picture-versions` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StoredBytes } from '@thrashplay/wishem-host-nodejs'
import type { Plugin } from 'vite'

export const PICTURE_VERSIONS_PATH = '/@wishem/picture-versions'

const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const NOT_STORE = 'The argument store is not "product" or "store".'
const NO_STORAGE = 'The store has no byte storage.'
const FAILED = 'The versions of the picture cannot be read.'

export interface PictureVersionsRoutesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
}

type Bytes = (store: 'product' | 'store') => StoredBytes | undefined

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
 * Makes the handler of the route. The handler gives `false`, and does nothing, for a different path.
 */
const createPictureVersionsRoutes = (bytes: Bytes, options: PictureVersionsRoutesOptions) => {
  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let url: URL
    try {
      url = new URL(request.url ?? '/', 'http://localhost')
    } catch {
      return false
    }
    if (url.pathname !== PICTURE_VERSIONS_PATH) {
      return false
    }
    request.on('error', () => undefined)
    response.on('error', () => undefined)

    const refuse = (status: number, error: string, headers: Record<string, string> = {}) => {
      answer(response, status, { error }, { Connection: 'close', ...headers })
    }

    if (request.method !== 'GET') {
      refuse(405, NOT_ALLOWED, { Allow: 'GET' })
      return true
    }
    const pageOrigin = options.pageOrigin()
    const origin = request.headers.origin
    if (request.headers.host !== hostOf(pageOrigin) || (origin !== undefined && origin !== pageOrigin)) {
      refuse(403, FOREIGN)
      return true
    }

    const [store = '', asset = '', component = '', field = ''] = ['store', 'asset', 'component', 'field'].map(
      (name) => url.searchParams.get(name) ?? '',
    )
    const missing = Object.entries({ store, asset, component, field }).find(([, value]) => value === '')
    if (missing !== undefined) {
      refuse(400, `The argument ${missing[0]} is missing.`)
      return true
    }
    if (store !== 'product' && store !== 'store') {
      refuse(400, NOT_STORE)
      return true
    }
    const stored = bytes(store)
    if (stored === undefined) {
      refuse(404, NO_STORAGE)
      return true
    }
    try {
      answer(response, 200, { versions: await stored.versions(asset, component, field) })
    } catch {
      refuse(500, FAILED)
    }
    return true
  }
}

/**
 * A Vite plugin that answers the route `/@wishem/picture-versions` in the page server.
 *
 * Only the exact origin and host of the page can use the route. A request can have no `Origin`.
 */
export const pictureVersionsPlugin = (bytes: Bytes, options: PictureVersionsRoutesOptions): Plugin => {
  const handle = createPictureVersionsRoutes(bytes, options)
  return {
    name: 'wishem-picture-versions',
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
