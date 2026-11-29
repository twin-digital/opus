import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createMcpHandler } from '@modelcontextprotocol/server'
import type { AuthInfo } from '@modelcontextprotocol/server'
import { toNodeHandler } from '@modelcontextprotocol/node'
import type { Hub } from '@thrashplay/wishem-hub'
import { GUIDE_FOLDER } from './guide.js'
import { createMcpServer } from './mcp.js'
import { createSessionRegistry } from './sessions.js'
import type { WishSession } from './sessions.js'
import type { Target, TargetFolders } from './tools/types.js'

export { WishSessionError } from './sessions.js'
export type { WishSession } from './sessions.js'

export interface ToolServerOptions {
  hub: Hub
  /** The store of each target. Default: `{ workbench: 'store', product: 'product' }`. */
  stores?: Readonly<Record<Target, string>>
  folders: Readonly<Partial<Record<Target, TargetFolders>>>
  /** Default 0: the system selects a port. */
  port?: number
  /** Default: `guide/` of the package. */
  guideFolder?: string
  /** For tests only: a call waits for this promise before it sends its input. */
  holdBeforeSubmit?: (tool: string) => Promise<void>
}

export interface ToolServer {
  /** For example `http://127.0.0.1:40123/mcp`. */
  readonly url: string
  /** Throws `WishSessionError` for a wish ID that is not correct or that an open session has. */
  openSession(wish: string): WishSession
  /** Closes each session, stops to listen, and releases the port. Gives the same promise on each call. */
  close(): Promise<void>
}

const DEFAULT_STORES = { workbench: 'store', product: 'product' } as const

const bearerToken = (header: string | undefined): string | undefined => {
  const match = /^Bearer (\S+)$/.exec(header ?? '')
  return match?.[1]
}

/** Rejects when the server cannot listen. */
export const startToolServer = async (options: ToolServerOptions): Promise<ToolServer> => {
  const stores = options.stores ?? DEFAULT_STORES
  const guideFolder = options.guideFolder ?? GUIDE_FOLDER
  let url = ''
  const sessions = createSessionRegistry(options.hub, () => url)

  const handler = createMcpHandler(
    (context) => {
      const wish = context.authInfo?.extra?.wish
      const session = typeof wish === 'string' ? sessions.get(wish) : undefined
      if (session === undefined) {
        throw new Error('The wish session is closed.')
      }
      return createMcpServer({
        port: session.port,
        stores,
        folders: options.folders,
        guideFolder,
        isOpen: session.isOpen,
        ...(options.holdBeforeSubmit === undefined ? {} : { holdBeforeSubmit: options.holdBeforeSubmit }),
      })
    },
    { legacy: 'stateless', onerror: () => undefined },
  )
  const handle = toNodeHandler(handler, { onerror: () => undefined })

  const server = createServer((req, res) => {
    const session = sessions.find(bearerToken(req.headers.authorization) ?? '')
    if (session === undefined) {
      res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end()
      return
    }
    if (new URL(req.url ?? '/', 'http://127.0.0.1').pathname !== '/mcp') {
      res.writeHead(404).end()
      return
    }
    const auth: AuthInfo = { token: '', clientId: session.wish, scopes: [], extra: { wish: session.wish } }
    void handle(Object.assign(req, { auth }), res)
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`

  let closing: Promise<void> | undefined
  const close = () => {
    closing ??= (async () => {
      await sessions.closeAll()
      await handler.close()
      server.closeAllConnections()
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve()
        })
      })
    })()
    return closing
  }

  return { url, openSession: sessions.open, close }
}
