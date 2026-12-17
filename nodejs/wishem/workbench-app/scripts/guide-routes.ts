// The route `/@wishem/guide` of the workbench process.
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

export const GUIDE_PATH = '/@wishem/guide'
export const GUIDE_MISSING = 'This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.'

const NOT_ALLOWED = 'The method is not allowed.'
const UNREADABLE = 'The guide cannot be read.'

export interface GuideRoutesOptions {
  /**
   * The absolute path of `PROJECT-GUIDE.md` of the project, or `undefined` with no project. Read at each request.
   */
  file: () => string | undefined
}

const answer = (
  response: ServerResponse,
  status: number,
  text: string,
  headers: Record<string, string> = {},
  body = true,
) => {
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'close',
    ...headers,
  })
  response.end(body ? text : undefined)
}

const send = async (request: IncomingMessage, response: ServerResponse, { file }: GuideRoutesOptions) => {
  const method = request.method ?? ''
  if (method !== 'GET' && method !== 'HEAD') {
    answer(response, 405, NOT_ALLOWED, { Allow: 'GET, HEAD' })
    return
  }
  const path = file()
  if (path === undefined) {
    answer(response, 404, GUIDE_MISSING, {}, method === 'GET')
    return
  }
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      answer(response, 404, GUIDE_MISSING, {}, method === 'GET')
    } else {
      answer(response, 500, UNREADABLE, {}, method === 'GET')
    }
    return
  }
  response.writeHead(200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': String(bytes.length),
    'Cache-Control': 'no-store',
  })
  response.end(method === 'GET' ? bytes : undefined)
}

/**
 * A Vite plugin that answers `GET` and `HEAD` of `/@wishem/guide` in the page server with the file `PROJECT-GUIDE.md`
 * of the project. The route reads only the file of `options.file`.
 */
export const guidePlugin = (options: GuideRoutesOptions): Plugin => ({
  name: 'wishem-guide',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').split('?', 1)[0]
      if (path !== GUIDE_PATH) {
        next()
        return
      }
      response.on('error', () => undefined)
      send(request, response, options).catch(() => {
        if (response.headersSent) {
          response.destroy()
        } else {
          answer(response, 500, UNREADABLE)
        }
      })
    })
  },
})
