// The route `POST /@wishem/session/errors` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { SessionLog } from '@thrashplay/wishem-host-nodejs/session-log'
import type { Plugin } from 'vite'
import { readBody } from './secret-routes.ts'

export const SESSION_ERRORS_PATH = '/@wishem/session/errors'

const MAX_BODY_BYTES = 4096
const MAX_TEXT = 500
const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const NOT_SHAPE = 'The body is not { "text": "<1 to 500 characters>" }.'

export interface SessionRoutesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
}

const answer = (response: ServerResponse, status: number, error?: string, headers: Record<string, string> = {}) => {
  if (response.destroyed || response.headersSent) {
    return
  }
  if (error === undefined) {
    response.writeHead(status, { 'Cache-Control': 'no-store', ...headers }).end()
    return
  }
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Connection: 'close',
    ...headers,
  })
  response.end(JSON.stringify({ error }))
}

const hostOf = (origin: string): string | undefined => {
  try {
    return new URL(origin).host
  } catch {
    return undefined
  }
}

/**
 * Gives the trimmed text of a body, or `undefined` when the body is not `{ "text": <1 to 500 characters> }`.
 */
const textOf = (body: string): string | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return undefined
  }
  const text = (parsed as { text?: unknown }).text
  if (typeof text !== 'string') {
    return undefined
  }
  const trimmed = text.trim()
  return trimmed.length >= 1 && trimmed.length <= MAX_TEXT ? trimmed : undefined
}

/**
 * Makes the handler of the route `POST /@wishem/session/errors`. A good body adds one `error` line to the log and gets 204.
 * The handler calls `next` for a different path.
 *
 * Only the exact origin and host of the page can use the route. A refusal writes no line.
 */
export const createSessionRoutes = (log: SessionLog, options: SessionRoutesOptions) => {
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    const method = request.method ?? ''
    if (method !== 'POST') {
      answer(response, 405, NOT_ALLOWED, { Allow: 'POST' })
      return
    }
    const pageOrigin = options.pageOrigin()
    if (request.headers.host !== hostOf(pageOrigin) || request.headers.origin !== pageOrigin) {
      answer(response, 403, FOREIGN)
      return
    }
    const tooLarge = () => {
      answer(response, 413, `The body has more than ${String(MAX_BODY_BYTES)} bytes.`)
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
    const text = textOf(body.text)
    if (text === undefined) {
      answer(response, 400, NOT_SHAPE)
      return
    }
    log.append({ kind: 'error', text })
    answer(response, 204)
  }

  return (request: IncomingMessage, response: ServerResponse, next: () => void): void => {
    let pathname: string
    try {
      pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    } catch {
      next()
      return
    }
    if (pathname !== SESSION_ERRORS_PATH) {
      next()
      return
    }
    request.on('error', () => undefined)
    response.on('error', () => undefined)
    handle(request, response).catch(() => {
      if (response.headersSent) {
        response.destroy()
      } else {
        answer(response, 500, 'The session log failed.')
      }
    })
  }
}

/**
 * A Vite plugin that answers the route `/@wishem/session/errors` in the page server.
 */
export const sessionPlugin = (log: SessionLog, options: SessionRoutesOptions): Plugin => {
  const handle = createSessionRoutes(log, options)
  return {
    name: 'wishem-session-errors',
    configureServer: (server) => {
      server.middlewares.use(handle)
    },
  }
}
