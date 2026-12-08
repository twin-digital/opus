import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { answerProblem } from './tools/reply.js'
import type { AnswerContext } from './tools/reply.js'
import { isWishId } from './wish-id.js'
import { liveInputs } from './runner/undo.js'
import { storeDesignerWish } from './tools/stored-wish.js'
import type { StoreWishContext, StoreWishResult } from './tools/stored-wish.js'
import type { WishPlace } from './wishes/wish-list.js'
import type { WishAnswer } from './wishes/answer.js'
import type { SessionState } from './tools/types.js'

export class WishSessionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WishSessionError'
  }
}

export interface WishSession {
  /**
   * For example `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`. The source of each change of the session.
   */
  readonly wish: string
  /**
   * For example `http://127.0.0.1:40123/mcp`.
   */
  readonly url: string
  /**
   * The bearer token. Give it only to the client of this wish.
   */
  readonly token: string
  /**
   * The answer of the agent. `undefined` when the agent made no reply, when the wish made a change after the reply,
   * or when the live inputs of the wish no longer pass the check of the reply.
   */
  answer(): WishAnswer | undefined
  /**
   * Writes the text of a wish from the panel of a component type as the stored wish of the designer in the script
   * sidecar of the type. Sends one input at most. Fails when the type is not in the model, or the write is refused.
   */
  storeWish(place: Extract<WishPlace, { kind: 'component-type' }>, text: string): Promise<StoreWishResult>
  /**
   * Gives the same promise on each call.
   */
  close(): Promise<void>
}

/**
 * The state of an open session inside the tool server.
 */
export interface OpenSession {
  readonly wish: string
  readonly port: Port
  readonly isOpen: () => boolean
  /**
   * Resolves when the session closes.
   */
  readonly whenClosed: Promise<void>
  /**
   * The state that the package tools keep between two calls.
   */
  readonly state: SessionState
  /**
   * Keeps the answer. `mark` is the last `seq` of the record at the reply.
   */
  readonly setAnswer: (answer: WishAnswer, mark: number) => void
}

const digest = (token: string): Buffer => createHash('sha256').update(token).digest()

export interface SessionRegistry {
  open(wish: string): WishSession
  /**
   * The open session of a token, compared by SHA-256 digest in constant time.
   */
  find(token: string): OpenSession | undefined
  /**
   * The open session of a wish ID.
   */
  get(wish: string): OpenSession | undefined
  closeAll(): Promise<void>
}

export const createSessionRegistry = (
  hub: Hub,
  url: () => string,
  targets: Pick<AnswerContext, 'stores' | 'codeParts'> & Pick<StoreWishContext, 'folders'>,
): SessionRegistry => {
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
    let closeSession: () => void = () => undefined
    const whenClosed = new Promise<void>((resolve) => {
      closeSession = resolve
    })
    const state: SessionState = {}
    let kept: { answer: WishAnswer; mark: number } | undefined
    const shutdown = () => {
      if (isOpen) {
        isOpen = false
        entries.delete(wish)
        port.close()
        closeSession()
      }
    }
    const setAnswer = (answer: WishAnswer, mark: number) => {
      kept = { answer, mark }
    }
    entries.set(wish, {
      session: { wish, port, isOpen: () => isOpen, whenClosed, state, setAnswer },
      digest: digest(token),
      shutdown,
    })
    const closed = Promise.resolve()
    return {
      wish,
      token,
      url: url(),
      storeWish: (place, text) =>
        storeDesignerWish(
          {
            port,
            wish,
            stores: targets.stores,
            folders: targets.folders,
            codeParts: targets.codeParts,
            isOpen: () => isOpen,
          },
          place,
          text,
        ),
      answer: () => {
        if (kept === undefined) {
          return undefined
        }
        const { answer, mark } = kept
        const live = liveInputs(hub.record())
        if (live.some((input) => input.source === wish && input.seq > mark && !input.type.startsWith('agent/'))) {
          return undefined
        }
        return answerProblem({ wish, record: () => hub.record(), ...targets }, answer) === undefined ? answer : (
            undefined
          )
      },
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
