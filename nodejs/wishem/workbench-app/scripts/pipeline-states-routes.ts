// The route `GET /@wishem/pipeline-states` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PipelineHistory } from '@thrashplay/wishem-image-pipeline/node'
import type { Plugin } from 'vite'

export const PIPELINE_STATES_PATH = '/@wishem/pipeline-states'

const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const NO_ASSET = 'The argument asset is missing.'
const NOT_IMAGE = 'The asset is not an image asset.'
const FAILED = 'The states were not read.'

export interface PipelineStatesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
  /**
   * The history of the states, when the workbench has a product.
   */
  history: () => PipelineHistory | undefined
  /**
   * True for the ID of an image asset of the product.
   */
  isImageAsset: (asset: string) => boolean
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
 * Makes the handler of the route `GET /@wishem/pipeline-states?asset=<id>`, which gives the result of `listStates`
 * after `idle`, so that a state that the history records now is in the list.
 * The handler gives `false`, and does nothing, for a different path. Only the page can use the route: the host must be
 * the host of the page, and an `Origin` header, when the request has one, must be its origin.
 */
export const createPipelineStatesRoutes =
  ({ pageOrigin, history, isImageAsset }: PipelineStatesOptions) =>
  async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let url: URL
    try {
      url = new URL(request.url ?? '/', 'http://localhost')
    } catch {
      return false
    }
    if (url.pathname !== PIPELINE_STATES_PATH) {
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
    const origin = pageOrigin()
    const given = request.headers.origin
    if (request.headers.host !== hostOf(origin) || (given !== undefined && given !== origin)) {
      refuse(403, FOREIGN)
      return true
    }
    const asset = url.searchParams.get('asset')
    if (asset === null || asset === '') {
      refuse(400, NO_ASSET)
      return true
    }
    const held = history()
    if (held === undefined || !isImageAsset(asset)) {
      refuse(404, NOT_IMAGE)
      return true
    }
    // The history records a state after the page sees it: wait for the open check.
    await held.idle()
    answer(response, 200, { states: await held.listStates(asset) })
    return true
  }

/**
 * A Vite plugin that answers the route `/@wishem/pipeline-states` in the page server.
 */
export const pipelineStatesPlugin = (options: PipelineStatesOptions): Plugin => {
  const handle = createPipelineStatesRoutes(options)
  return {
    name: 'wishem-pipeline-states',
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
