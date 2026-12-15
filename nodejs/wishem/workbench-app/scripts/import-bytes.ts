// The route `POST /import` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StoredBytes } from '@thrashplay/wishem-host-nodejs'
import { describeBytes } from '@thrashplay/wishem-host-nodejs/describe-bytes'
import { isAllowedOrigin } from '@thrashplay/wishem-host-nodejs/link-server'
import type { Plugin } from 'vite'
import { IMPORT_TYPES } from '../src/tools/import-type.ts'

export interface ImportLimits {
  /**
   * The most bytes of a body.
   */
  maxBytes: number
  /**
   * The time in which a body must be complete, in milliseconds.
   */
  bodyMs: number
  /**
   * The most imports that run at the same time.
   */
  maxActive: number
}

export const DEFAULT_IMPORT_LIMITS: ImportLimits = { maxBytes: 33_554_432, bodyMs: 30_000, maxActive: 2 }

const MAX_NAME_UNITS = 255
const MAX_SIDE = 16_384
const MAX_PIXELS = 67_108_864

export interface ImportOptions {
  /**
   * The workbench byte storage. A request with `store=workbench` also keeps the bytes there.
   */
  workbench: () => Pick<StoredBytes, 'put'>
  log: (line: string) => void
  limits?: Partial<ImportLimits>
}

type Body = { kind: 'done'; data: Buffer } | { kind: 'large' } | { kind: 'late' } | { kind: 'gone' }

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * The part of a file name that `put` gets: no folder, no last `.png`, `.jpg`, `.jpeg`, or `.webp`. `undefined` when it is empty.
 */
const stemOf = (name: string): string | undefined => {
  const stem = name
    .slice(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1)
    .replace(/\.(?:png|jpe?g|webp)$/i, '')
  return stem === '' ? undefined : stem
}

const nameIsCorrect = (name: string | null): name is string =>
  name !== null && name.length >= 1 && name.length <= MAX_NAME_UNITS && !/\p{Cc}/u.test(name)

const answer = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  if (response.destroyed || response.headersSent) {
    return
  }
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
  response.end(JSON.stringify(body))
}

/**
 * Reads the body with the limit of its size and of its time. Releases the chunks of a body that stops.
 */
const readBody = (request: IncomingMessage, limits: ImportLimits): Promise<Body> =>
  new Promise((resolve) => {
    let chunks: Buffer[] = []
    let size = 0
    let timer: NodeJS.Timeout | undefined
    let finished = false
    const finish = (result: Body) => {
      if (finished) {
        return
      }
      clearTimeout(timer)
      timer = undefined
      finished = true
      chunks = []
      request.off('data', onData)
      request.off('end', onEnd)
      request.off('error', onGone)
      request.off('close', onClose)
      request.pause()
      resolve(result)
    }
    const onData = (chunk: Buffer) => {
      size += chunk.length
      if (size > limits.maxBytes) {
        finish({ kind: 'large' })
        return
      }
      chunks.push(chunk)
    }
    const onEnd = () => {
      finish({ kind: 'done', data: Buffer.concat(chunks) })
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
    timer = setTimeout(() => {
      finish({ kind: 'late' })
    }, limits.bodyMs)
  })

/**
 * Makes the handler of `POST /import`. The handler gives `false`, and does nothing, for a different path.
 * It checks the request in the order of the design, keeps the body with `put`, and answers with JSON.
 * With `store=workbench`, it keeps the body in the storage of `source` and then in the workbench byte storage.
 */
export const createImportHandler = (source: () => Pick<StoredBytes, 'put'> | undefined, options: ImportOptions) => {
  const limits: ImportLimits = { ...DEFAULT_IMPORT_LIMITS, ...options.limits }
  let active = 0

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let url: URL
    try {
      url = new URL(request.url ?? '/', 'http://localhost')
    } catch {
      return false
    }
    if (url.pathname !== '/import') {
      return false
    }
    request.on('error', () => undefined)
    response.on('error', () => undefined)

    const close = { Connection: 'close' }
    const refuse = (status: number, error: string, headers: Record<string, string> = {}) => {
      answer(response, status, { error }, { ...close, ...headers })
    }

    if (request.method !== 'POST') {
      refuse(405, 'Use POST', { Allow: 'POST' })
      return true
    }
    const origin = request.headers.origin
    if (origin === undefined || !isAllowedOrigin(origin)) {
      refuse(403, 'The origin is not permitted')
      return true
    }
    const type = IMPORT_TYPES.find((candidate) => candidate === request.headers['content-type'])
    if (type === undefined) {
      refuse(415, 'Use Content-Type image/png, image/jpeg, or image/webp')
      return true
    }
    const name = url.searchParams.get('name')
    if (!nameIsCorrect(name)) {
      refuse(400, 'The name is not correct')
      return true
    }
    const tooLarge = () => {
      refuse(413, `The body has more than ${String(limits.maxBytes)} bytes`)
    }
    const length = request.headers['content-length']
    if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > limits.maxBytes)) {
      tooLarge()
      return true
    }
    const bytes = source()
    if (bytes === undefined) {
      refuse(503, 'The workbench has no product')
      return true
    }
    if (active >= limits.maxActive) {
      refuse(429, 'Too many imports run')
      return true
    }

    active += 1
    try {
      const body = await readBody(request, limits)
      if (body.kind === 'gone') {
        return true
      }
      if (body.kind === 'large') {
        tooLarge()
        return true
      }
      if (body.kind === 'late') {
        refuse(408, 'The body did not arrive in time')
        return true
      }
      const entry = describeBytes(body.data)
      const { width, height } = entry
      if (
        entry.mediaType !== type ||
        width === undefined ||
        height === undefined ||
        width > MAX_SIDE ||
        height > MAX_SIDE ||
        width * height > MAX_PIXELS
      ) {
        answer(response, 415, { error: 'The body is not an image of the type of the request' })
        return true
      }
      const stem = stemOf(name)
      try {
        const putOptions = stem === undefined ? {} : { name: stem }
        let result = await bytes.put(body.data, putOptions)
        if (result.ok && url.searchParams.get('store') === 'workbench') {
          const kept = await options.workbench().put(body.data, putOptions)
          result = kept.ok ? result : kept
        }
        if (result.ok) {
          answer(response, 200, { hash: result.hash, entry: result.entry })
        } else {
          options.log(`wishem: error: the import was refused (${oneLine(result.reason)})`)
          answer(response, 503, { error: 'The workbench does not run' })
        }
      } catch (error) {
        const message = oneLine(error instanceof Error ? error.message : String(error))
        options.log(`wishem: error: the import failed (${message})`)
        answer(response, 500, { error: 'The import failed' })
      }
      return true
    } finally {
      active -= 1
    }
  }
}

/**
 * A Vite plugin that answers `POST /import` in the page server.
 */
export const importPlugin = (source: () => Pick<StoredBytes, 'put'> | undefined, options: ImportOptions): Plugin => {
  const handle = createImportHandler(source, options)
  return {
    name: 'wishem-import',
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
              answer(response, 500, { error: 'The import failed' }, { Connection: 'close' })
            }
          },
        )
      })
    },
  }
}
