import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AuthInfo } from '@modelcontextprotocol/server'
import type { OpenSession, SessionRegistry } from './sessions.js'

const bearerToken = (header: string | undefined): string | undefined => /^Bearer (\S+)$/i.exec(header ?? '')?.[1]

/**
 * Checks, in this order: the host name and the port of `Host`, no `Origin`, and the token of an open wish session. Answers `403` or
 * `401` and returns `undefined` when a check fails. Else returns the session, and sets `req.auth`.
 */
export const checkAccess = (
  sessions: SessionRegistry,
  port: number,
  req: IncomingMessage & { auth?: AuthInfo },
  res: ServerResponse,
): OpenSession | undefined => {
  const host = req.headers.host
  if (host !== `127.0.0.1:${String(port)}` && host !== `localhost:${String(port)}`) {
    res.writeHead(403).end()
    return undefined
  }
  if (req.headers.origin !== undefined) {
    res.writeHead(403).end()
    return undefined
  }
  const session = sessions.find(bearerToken(req.headers.authorization) ?? '')
  if (session === undefined) {
    res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end()
    return undefined
  }
  req.auth = { token: '', clientId: session.wish, scopes: [], extra: { wish: session.wish } }
  return session
}
