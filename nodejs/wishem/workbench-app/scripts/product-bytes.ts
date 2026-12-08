// The route `/constructs/<id>/bytes/<hash>` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ConstructManager } from '@thrashplay/wishem-construct-manager/node'
import type { ByteIndexPart } from '@thrashplay/wishem-core'
import { createBytesHandler, type BytesSource } from '@thrashplay/wishem-host-nodejs'
import type { Plugin } from 'vite'

const BYTES_PATH = /^\/constructs\/([^/]+)\/bytes\//

/**
 * The decoded ID of a path segment, or `''` when the segment does not decode.
 */
export const decodeConstructId = (encoded: string): string => {
  try {
    return decodeURIComponent(encoded)
  } catch {
    return ''
  }
}

const noStore = (request: IncomingMessage, response: ServerResponse, status: number, error: string) => {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' })
  response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ error }))
}

/**
 * Answers `/constructs/<id>/bytes/<hash>` for a running product construct from the bytes of the store `product`.
 * `workbench` is the trusted source. The part `bytes` of the construct is the second source, with the same read.
 */
export const productBytesPlugin = (manager: () => ConstructManager | undefined, workbench: BytesSource): Plugin => ({
  name: 'wishem-product-bytes',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      const url = request.url ?? ''
      const path = url.split('?')[0] ?? ''
      const encoded = BYTES_PATH.exec(path)?.[1]
      if (encoded === undefined) {
        next()
        return
      }
      const handle = async () => {
        const construct = manager()?.running.get(decodeConstructId(encoded))
        if (construct === undefined) {
          noStore(request, response, 404, 'No bytes for this hash')
          return
        }
        const source: BytesSource = {
          entries: () => construct.reader.read().bytes as ByteIndexPart | undefined,
          read: (hash) => workbench.read(hash),
        }
        await createBytesHandler([workbench, source])(request, response, `/bytes/${path.replace(BYTES_PATH, '')}`)
      }
      handle().catch(() => {
        if (response.headersSent) {
          response.destroy()
        } else {
          noStore(request, response, 503, 'The bytes cannot be read now')
        }
      })
    })
  },
})
