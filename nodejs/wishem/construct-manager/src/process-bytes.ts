export interface BytesRequestsOptions {
  /** Sends a message to the parent. Rejects when the send fails. */
  send: (message: object) => Promise<void>
  /** The limit of the wait for an answer, in milliseconds. */
  answerMs: number
}

export interface BytesRequests {
  /** Asks the parent for the bytes of a hash. Resolves `undefined` for no bytes. Rejects for an error, for no answer in `answerMs`, and for a failed send. */
  read(hash: string): Promise<Uint8Array | undefined>
  /** Gives a message of the parent. A message that is not an answer to an open request does nothing. */
  answer(message: unknown): void
}

interface Pending {
  resolve: (bytes: Uint8Array | undefined) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

/** The open requests for bytes of a product construct process. */
export const createBytesRequests = ({ send, answerMs }: BytesRequestsOptions): BytesRequests => {
  const pending = new Map<number, Pending>()
  let next = 0

  const take = (request: number): Pending | undefined => {
    const entry = pending.get(request)
    if (entry !== undefined) {
      pending.delete(request)
      clearTimeout(entry.timer)
    }
    return entry
  }

  return {
    read: (hash) =>
      new Promise<Uint8Array | undefined>((resolve, reject) => {
        next += 1
        const request = next
        const timer = setTimeout(() => {
          take(request)?.reject(new Error(`The parent did not answer in ${answerMs} ms.`))
        }, answerMs)
        pending.set(request, { resolve, reject, timer })
        send({ t: 'bytes', request, hash }).catch((error: unknown) => {
          take(request)?.reject(error instanceof Error ? error : new Error(String(error)))
        })
      }),
    answer: (message) => {
      const item = (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>
      if (item.t !== 'bytes-answer' || typeof item.request !== 'number') {
        return
      }
      const entry = take(item.request)
      if (entry === undefined) {
        return
      }
      if (item.error === true) {
        entry.reject(new Error('The bytes cannot be read now.'))
      } else if (typeof item.base64 === 'string') {
        entry.resolve(new Uint8Array(Buffer.from(item.base64, 'base64')))
      } else {
        entry.resolve(undefined)
      }
    },
  }
}
