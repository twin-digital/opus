import type { IncomingMessage, ServerResponse } from 'node:http'
import { hostHeaderValidation } from '@modelcontextprotocol/node'
import type { AuthInfo } from '@modelcontextprotocol/server'
import type { OpenSession, SessionRegistry } from './sessions.js'

const validateHost = hostHeaderValidation(['127.0.0.1', 'localhost'])

const bearerToken = (header: string | undefined): string | undefined => /^Bearer (\S+)$/.exec(header ?? '')?.[1]

/**
 * Checks, in this order: the host name of `Host`, no `Origin`, and the token of an open wish session. Answers `403` or
 * `401` and returns `undefined` when a check fails. Else returns the session, and sets `req.auth`.
 */
export const checkAccess = (
  sessions: SessionRegistry,
  req: IncomingMessage & { auth?: AuthInfo },
  res: ServerResponse,
): OpenSession | undefined => {
  if (!validateHost(req, res)) {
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
