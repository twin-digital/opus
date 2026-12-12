// The route `POST /@wishem/code/save` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { SaveCodeArgs, SaveCodeOutcome } from '@thrashplay/wishem-agent'
import type { Plugin } from 'vite'
import { readBody } from './secret-routes.ts'

export const CODE_SAVE_PATH = '/@wishem/code/save'

const MAX_BODY_BYTES = 2 * 1024 * 1024
const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const NOT_SHAPE = 'The body is not { "target": "product" | "workbench", "path", "code", "base" } with strings.'

export interface CodeRoutesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
}

type Save = (args: SaveCodeArgs) => Promise<SaveCodeOutcome>

const answer = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  if (response.destroyed || response.headersSent) {
    return
  }
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...(status === 200 ? {} : { Connection: 'close' }),
    ...headers,
  })
  response.end(JSON.stringify(body))
}

const refuse = (response: ServerResponse, status: number, error: string, headers?: Record<string, string>) => {
  answer(response, status, { error }, headers)
}

const hostOf = (origin: string): string | undefined => {
  try {
    return new URL(origin).host
  } catch {
    return undefined
  }
}

/**
 * Gives the arguments of a save, or `undefined` when the body is not of the shape.
 */
const argsOf = (body: string): SaveCodeArgs | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return undefined
  }
  const { target, path, code, base } = parsed as Record<string, unknown>
  if ((target !== 'product' && target !== 'workbench') || typeof path !== 'string') {
    return undefined
  }
  if (typeof code !== 'string' || typeof base !== 'string') {
    return undefined
  }
  return { target, path, code, base }
}

/**
 * Makes the handler of the route `POST /@wishem/code/save`. A good body calls `save` and gets 200 with the outcome as JSON.
 * The handler gives `false`, and answers nothing, for a different path.
 *
 * Only the exact origin and host of the page can use the route. A refusal saves nothing.
 */
export const createCodeRoutes = (save: Save, options: CodeRoutesOptions) => {
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    if ((request.method ?? '') !== 'POST') {
      refuse(response, 405, NOT_ALLOWED, { Allow: 'POST' })
      return
    }
    const pageOrigin = options.pageOrigin()
    if (request.headers.host !== hostOf(pageOrigin) || request.headers.origin !== pageOrigin) {
      refuse(response, 403, FOREIGN)
      return
    }
    const tooLarge = () => {
      refuse(response, 413, `The body has more than ${String(MAX_BODY_BYTES)} bytes.`)
    }
    const length = request.headers['content-length']
    if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
      tooLarge()
      return
    }
    const body = await readBody(request, MAX_BODY_BYTES)
    if (body.kind === 'gone') {
      return
    }
    if (body.kind === 'large') {
      tooLarge()
      return
    }
    const args = argsOf(body.text)
    if (args === undefined) {
      refuse(response, 400, NOT_SHAPE)
      return
    }
    answer(response, 200, await save(args))
  }

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let pathname: string
    try {
      pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    } catch {
      return false
    }
    if (pathname !== CODE_SAVE_PATH) {
      return false
    }
    request.on('error', () => undefined)
    response.on('error', () => undefined)
    try {
      await handle(request, response)
    } catch {
      if (response.headersSent) {
        response.destroy()
      } else {
        refuse(response, 500, 'The save failed.')
      }
    }
    return true
  }
}

/**
 * A Vite plugin that answers the route `/@wishem/code/save` in the page server.
 */
export const codePlugin = (save: Save, options: CodeRoutesOptions): Plugin => {
  const handle = createCodeRoutes(save, options)
  return {
    name: 'wishem-code-save',
    configureServer: (server) => {
      server.middlewares.use((request, response, next) => {
        handle(request, response).then(
          (handled) => {
            if (!handled) {
              next()
            }
          },
          () => {
            response.destroy()
          },
        )
      })
    },
  }
}
