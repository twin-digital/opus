// The routes `/@wishem/secrets` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { secretNameProblem } from '@thrashplay/wishem-core'
import { SecretStoreError, secretValueProblem, type SecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import type { Plugin } from 'vite'

export const SECRETS_PATH = '/@wishem/secrets'

const DEFAULT_MAX_BODY_BYTES = 16_384
const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_JSON = 'The body is not JSON.'
const NOT_SHAPE = 'The body is not { "value": "<text>" }.'
const NOT_ALLOWED = 'The method is not allowed.'
const NOT_CONTENT_TYPE = 'The content type must be application/json.'
const FAILED = 'The secret store failed.'

export interface SecretRoutesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
  /**
   * The most bytes of a body. Default 16384.
   */
  maxBodyBytes?: number
}

const answer = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  if (response.destroyed || response.headersSent) {
    return
  }
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
  response.end(JSON.stringify(body))
}

export type Body = { kind: 'done'; text: string } | { kind: 'large' } | { kind: 'gone' }

/**
 * Reads the body and stops at the first byte above the limit.
 */
export const readBody = (request: IncomingMessage, limit: number): Promise<Body> =>
  new Promise((resolve) => {
    const chunks: Buffer[] = []
    let size = 0
    let finished = false
    const finish = (result: Body) => {
      if (finished) {
        return
      }
      finished = true
      request.off('data', onData)
      request.off('end', onEnd)
      request.off('error', onGone)
      request.off('close', onClose)
      request.pause()
      resolve(result)
    }
    const onData = (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        chunks.length = 0
        finish({ kind: 'large' })
        return
      }
      chunks.push(chunk)
    }
    const onEnd = () => {
      finish({ kind: 'done', text: Buffer.concat(chunks).toString('utf8') })
    }
    const onGone = () => {
      finish({ kind: 'gone' })
    }
    const onClose = () => {
      if (!request.complete) {
        finish({ kind: 'gone' })
      }
    }
    request.on('data', onData)
    request.on('end', onEnd)
    request.on('error', onGone)
    request.on('close', onClose)
  })

const hostOf = (origin: string): string | undefined => {
  try {
    return new URL(origin).host
  } catch {
    return undefined
  }
}

/**
 * Makes the handler of the routes `GET /@wishem/secrets`, `PUT /@wishem/secrets/<name>`, and
 * `DELETE /@wishem/secrets/<name>`. The handler gives `false`, and does nothing, for a different path.
 *
 * Only the exact origin and host of the page can use a route. No answer holds a value, a part of a body, or the message
 * of the JSON parser, and the handler logs no line.
 */
export const createSecretRoutes = (store: SecretStore, options: SecretRoutesOptions) => {
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let url: URL
    try {
      url = new URL(request.url ?? '/', 'http://localhost')
    } catch {
      return false
    }
    const collection = url.pathname === SECRETS_PATH
    if (!collection && !url.pathname.startsWith(`${SECRETS_PATH}/`)) {
      return false
    }
    request.on('error', () => undefined)
    response.on('error', () => undefined)

    const refuse = (status: number, error: string, headers: Record<string, string> = {}) => {
      answer(response, status, { error }, { Connection: 'close', ...headers })
    }
    const storeFailed = (error: unknown) => {
      refuse(500, error instanceof SecretStoreError ? error.message : FAILED)
    }

    const method = request.method ?? ''
    const allowed = collection ? ['GET'] : ['PUT', 'DELETE']
    if (!allowed.includes(method)) {
      refuse(405, NOT_ALLOWED, { Allow: allowed.join(', ') })
      return true
    }

    const pageOrigin = options.pageOrigin()
    const origin = request.headers.origin
    if (
      request.headers.host !== hostOf(pageOrigin) ||
      (origin === undefined ? method !== 'GET' : origin !== pageOrigin)
    ) {
      refuse(403, FOREIGN)
      return true
    }

    if (collection) {
      try {
        answer(response, 200, { file: store.file, names: await store.names() })
      } catch (error) {
        storeFailed(error)
      }
      return true
    }

    let name: string
    try {
      name = decodeURIComponent(url.pathname.slice(SECRETS_PATH.length + 1))
    } catch {
      refuse(400, 'The secret name is not correct.')
      return true
    }
    const nameProblem = secretNameProblem(name)
    if (nameProblem !== undefined) {
      refuse(400, nameProblem)
      return true
    }

    if (method === 'DELETE') {
      try {
        if (!(await store.remove(name))) {
          refuse(404, `The secret store has no secret "${name}".`)
          return true
        }
        answer(response, 200, { names: await store.names() })
      } catch (error) {
        storeFailed(error)
      }
      return true
    }

    const contentType = request.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
    if (contentType !== 'application/json') {
      refuse(415, NOT_CONTENT_TYPE)
      return true
    }
    const tooLarge = () => {
      refuse(413, `The body has more than ${String(maxBodyBytes)} bytes.`)
    }
    const length = request.headers['content-length']
    if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > maxBodyBytes)) {
      tooLarge()
      return true
    }
    const body = await readBody(request, maxBodyBytes)
    if (body.kind === 'gone') {
      return true
    }
    if (body.kind === 'large') {
      tooLarge()
      return true
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(body.text)
    } catch {
      refuse(400, NOT_JSON)
      return true
    }
    const value =
      (
        typeof parsed === 'object' &&
        parsed !== null &&
        !Array.isArray(parsed) &&
        Object.keys(parsed).join() === 'value'
      ) ?
        (parsed as { value: unknown }).value
      : undefined
    if (typeof value !== 'string') {
      refuse(400, NOT_SHAPE)
      return true
    }
    const valueProblem = secretValueProblem(value)
    if (valueProblem !== undefined) {
      refuse(400, valueProblem)
      return true
    }
    try {
      await store.set(name, value)
      answer(response, 200, { names: await store.names() })
    } catch (error) {
      storeFailed(error)
    }
    return true
  }
}

/**
 * A Vite plugin that answers the routes `/@wishem/secrets` in the page server.
 */
export const secretsPlugin = (store: SecretStore, options: SecretRoutesOptions): Plugin => {
  const handle = createSecretRoutes(store, options)
  return {
    name: 'wishem-secrets',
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
