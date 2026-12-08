import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, sep } from 'node:path'

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}

const notFound = (response: ServerResponse) => {
  response.writeHead(404, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify({ error: 'Not found' }))
}

/**
 * Gives the file path of a request path inside `root`, or undefined when the path leaves `root`.
 */
const resolveInside = (root: string, requestPath: string): string | undefined => {
  let decoded: string
  try {
    decoded = decodeURIComponent(requestPath)
  } catch {
    return undefined
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    return undefined
  }
  const segments = decoded.split('/').filter((segment) => segment !== '')
  if (segments.some((segment) => segment === '..' || segment === '.')) {
    return undefined
  }
  const target = join(root, ...(segments.length === 0 ? ['index.html'] : segments))
  return target.startsWith(root + sep) ? target : undefined
}

/**
 * Makes a request handler that sends the files of `root` for `GET` and `HEAD`. Each other request gets status 404.
 */
export const createStaticFiles = (root: string) => {
  const base = join(root)
  const realBase = realpath(base).catch(() => base)
  const isInside = async (real: string) => real.startsWith((await realBase) + sep)
  const respond = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      notFound(response)
      return
    }
    const pathname = (request.url ?? '/').split(/[?#]/)[0] ?? '/'
    const file = resolveInside(base, pathname)
    const real = file === undefined ? undefined : await realpath(file).catch(() => undefined)
    const info = real === undefined ? undefined : await stat(real).catch(() => undefined)
    if (file === undefined || real === undefined || !(await isInside(real)) || !info?.isFile()) {
      notFound(response)
      return
    }
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size,
    })
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    createReadStream(real)
      .on('error', () => {
        response.destroy()
      })
      .pipe(response)
  }
  return (request: IncomingMessage, response: ServerResponse): void => {
    respond(request, response).catch(() => {
      response.destroy()
    })
  }
}
