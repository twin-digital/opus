// The route `/@wishem/export/download` of the workbench process.
import { open, realpath, stat, type FileHandle } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { ExportPart } from '@thrashplay/wishem-windows-export/part'
import type { Plugin } from 'vite'

export const EXPORT_DOWNLOAD_PATH = '/@wishem/export/download'

const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const NONE = 'No export to download.'
const FAILED = 'The download failed.'

export interface ExportRoutesOptions {
  /**
   * The project root.
   */
  root: string
  /**
   * The host of the page, for example `127.0.0.1:5173`. Read at each request.
   */
  pageHost: () => string
  readPart: () => ExportPart | undefined
}

const answer = (response: ServerResponse, status: number, error: string, headers: Record<string, string> = {}) => {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Connection: 'close',
    ...headers,
  })
  response.end(JSON.stringify({ error }))
}

/**
 * The value of `Content-Disposition`: an ASCII name for each client, and the UTF-8 name of RFC 5987.
 */
const attachment = (name: string): string => {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_')
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
}

/**
 * Opens `file` of the root. Gives `undefined` when it is not a regular file whose real path is below the root.
 */
const openBelow = async (root: string, file: string): Promise<FileHandle | undefined> => {
  try {
    const real = await realpath(resolve(root, file))
    if (!real.startsWith((await realpath(root)) + sep) || !(await stat(real)).isFile()) {
      return undefined
    }
    return await open(real, 'r')
  } catch {
    return undefined
  }
}

const download = async (
  request: IncomingMessage,
  response: ServerResponse,
  { root, pageHost, readPart }: ExportRoutesOptions,
): Promise<void> => {
  const method = request.method ?? ''
  if (method !== 'GET' && method !== 'HEAD') {
    answer(response, 405, NOT_ALLOWED, { Allow: 'GET, HEAD' })
    return
  }
  if (request.headers.host !== pageHost()) {
    answer(response, 403, FOREIGN)
    return
  }
  const state = readPart()?.state
  const handle = state?.status === 'done' ? await openBelow(root, state.file) : undefined
  if (state?.status !== 'done' || handle === undefined) {
    answer(response, 404, NONE)
    return
  }
  try {
    // A new export renames a new file into place, so the open file keeps this size.
    const { size } = await handle.stat()
    response.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Length': String(size),
      'Content-Disposition': attachment(basename(state.file)),
      'Cache-Control': 'no-store',
    })
    if (method === 'HEAD') {
      response.end()
      return
    }
    await pipeline(handle.createReadStream({ autoClose: false }), response)
  } finally {
    await handle.close()
  }
}

/**
 * A Vite plugin that answers `GET` and `HEAD` of `/@wishem/export/download` in the page server with the file of the
 * `done` export.
 */
export const exportPlugin = (options: ExportRoutesOptions): Plugin => ({
  name: 'wishem-export',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').split('?', 1)[0]
      if (path !== EXPORT_DOWNLOAD_PATH) {
        next()
        return
      }
      response.on('error', () => undefined)
      download(request, response, options).catch(() => {
        // A client that goes away stops the stream.
        if (response.headersSent) {
          response.destroy()
        } else {
          answer(response, 500, FAILED)
        }
      })
    })
  },
})
