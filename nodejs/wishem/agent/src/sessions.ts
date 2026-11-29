import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { isWishId } from './wish-id.js'

export class WishSessionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WishSessionError'
  }
}

export interface WishSession {
  /** For example `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`. The source of each change of the session. */
  readonly wish: string
  /** For example `http://127.0.0.1:40123/mcp`. */
  readonly url: string
  /** The bearer token. Give it only to the client of this wish. */
  readonly token: string
  /** Gives the same promise on each call. */
  close(): Promise<void>
}

/** The state of an open session inside the tool server. */
export interface OpenSession {
  readonly wish: string
  readonly port: Port
  readonly isOpen: () => boolean
}

const digest = (token: string): Buffer => createHash('sha256').update(token).digest()

export interface SessionRegistry {
  open(wish: string): WishSession
  /** The open session of a token, compared by SHA-256 digest in constant time. */
  find(token: string): OpenSession | undefined
  /** The open session of a wish ID. */
  get(wish: string): OpenSession | undefined
  closeAll(): Promise<void>
}

export const createSessionRegistry = (hub: Hub, url: () => string): SessionRegistry => {
  interface Entry {
    session: OpenSession
    digest: Buffer
    shutdown: () => void
  }
  const entries = new Map<string, Entry>()
  let isClosed = false

  const open = (wish: string): WishSession => {
    if (isClosed) {
      throw new WishSessionError('The tool server is closed.')
    }
    if (!isWishId(wish)) {
      throw new WishSessionError(
        `The wish ID "${wish}" is not correct. A wish ID has the form wish-<UUID in lowercase>.`,
      )
    }
    if (entries.has(wish)) {
      throw new WishSessionError(`A wish session with the wish ID "${wish}" is open.`)
    }
    const port = hub.attach({ id: wish, kind: 'input' })
    const token = randomBytes(32).toString('base64url')
    let isOpen = true
    const shutdown = () => {
      if (isOpen) {
        isOpen = false
        entries.delete(wish)
        port.close()
      }
    }
    entries.set(wish, { session: { wish, port, isOpen: () => isOpen }, digest: digest(token), shutdown })
    const closed = Promise.resolve()
    return {
      wish,
      token,
      url: url(),
      close: () => {
        shutdown()
        return closed
      },
    }
  }

  const find = (token: string): OpenSession | undefined => {
    const candidate = digest(token)
    let found: OpenSession | undefined
    for (const entry of entries.values()) {
      if (timingSafeEqual(candidate, entry.digest)) {
        found = entry.session
      }
    }
    return found
  }

  return {
    open,
    find,
    get: (wish) => entries.get(wish)?.session,
    closeAll: () => {
      isClosed = true
      for (const entry of [...entries.values()]) {
        entry.shutdown()
      }
      return Promise.resolve()
    },
  }
}
