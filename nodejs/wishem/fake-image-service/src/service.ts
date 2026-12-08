import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { checkBody } from './check-body.js'
import { FAKE_PNG_BASE64, FAKE_PNGS_BASE64 } from './fake-png.js'

export const FAKE_IMAGE_PATH = '/v2/create-image-pixen'

const MAX_BODY_BYTES = 1024 * 1024

export type FakeAuth = 'ok' | 'missing' | 'wrong'

export interface FakeRequest {
  readonly seq: number
  readonly method: string
  readonly path: string
  readonly auth: FakeAuth
  /**
   * The parsed JSON, the text when it is not JSON, or null.
   */
  readonly body: unknown
  /**
   * The status of the response; null while it waits, `aborted` when the client closed first.
   */
  readonly status: number | 'aborted' | null
}

export interface FakeImageServiceOptions {
  readonly key: string
  /**
   * The port to listen on. The default 0 gives a free port.
   */
  readonly port?: number
  /**
   * `sequence` gives the files of `FAKE_PNGS` in order, then starts again. The default `same` gives `FAKE_PNG`.
   */
  readonly images?: 'same' | 'sequence'
  /**
   * Called once for each entry, with its final status.
   */
  readonly onLog?: (entry: FakeRequest) => void
}

export interface FakeImageService {
  /**
   * `http://127.0.0.1:<port>`
   */
  readonly url: string
  readonly port: number
  requests(): readonly FakeRequest[]
  /**
   * Resolves with the entry of the first request that arrives after the call.
   */
  nextRequest(): Promise<FakeRequest>
  /**
   * Each later response waits until `release()` or `close()`.
   */
  hold(): void
  /**
   * Sends each waiting response and turns `hold` off.
   */
  release(): void
  /**
   * The next request that passes the checks up to the body gets this status and body.
   */
  failNext(status: number, body: unknown): void
  close(): Promise<void>
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] }
type Entry = Mutable<FakeRequest>

interface Reply {
  readonly status: number
  readonly body: unknown
  readonly close?: boolean
}

interface Held {
  readonly entry: Entry
  readonly send: () => void
}

const imageBody = (base64: string) => ({
  usage: { type: 'usd', usd: 0 },
  image: { type: 'base64', base64: `data:image/png;base64,${base64}` },
})

const readBody = (req: IncomingMessage): Promise<{ text: string; tooLarge: boolean }> =>
  new Promise((resolve) => {
    const chunks: Buffer[] = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
      } else if (!tooLarge) {
        chunks.push(chunk)
      }
    })
    req.on('end', () => {
      resolve({ text: tooLarge ? '' : Buffer.concat(chunks).toString('utf8'), tooLarge })
    })
    req.on('error', () => undefined)
  })

const authOf = (header: string | undefined, key: string): FakeAuth => {
  if (header === undefined) {
    return 'missing'
  }
  return header === `Bearer ${key}` ? 'ok' : 'wrong'
}

/**
 * Starts the fake image service on 127.0.0.1.
 */
export const startFakeImageService = async (options: FakeImageServiceOptions): Promise<FakeImageService> => {
  const { key, port = 0, images = 'same', onLog } = options
  if (key === '') {
    throw new Error('The key of the fake image service is empty.')
  }

  const entries: Entry[] = []
  const held: Held[] = []
  const failures: Reply[] = []
  let arrivals: ((entry: FakeRequest) => void)[] = []
  let holding = false
  let given = 0
  let closing: Promise<void> | undefined

  const finish = (entry: Entry, status: number | 'aborted') => {
    if (entry.status !== null) {
      return
    }
    entry.status = status
    onLog?.({ ...entry })
  }

  const send = (entry: Entry, res: ServerResponse, reply: Reply) => {
    if (res.destroyed || entry.status !== null) {
      return
    }
    finish(entry, reply.status)
    const text = JSON.stringify(reply.body)
    res.writeHead(reply.status, {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(text),
      ...(reply.close ? { connection: 'close' } : {}),
    })
    res.end(text)
  }

  const nextImage = (): string =>
    images === 'sequence' ? (FAKE_PNGS_BASE64[given++ % FAKE_PNGS_BASE64.length] ?? FAKE_PNG_BASE64) : FAKE_PNG_BASE64

  const decide = (method: string, path: string, auth: FakeAuth, tooLarge: boolean, text: string): Reply => {
    if (path !== FAKE_IMAGE_PATH) {
      return { status: 404, body: { detail: 'Not Found' } }
    }
    if (method !== 'POST') {
      return { status: 405, body: { detail: 'Method Not Allowed' } }
    }
    if (tooLarge) {
      return { status: 413, body: { detail: 'Request too large' }, close: true }
    }
    if (auth !== 'ok') {
      return { status: 401, body: { detail: 'Invalid API token' } }
    }
    const { problem } = checkBody(text)
    if (problem) {
      return { status: 422, body: { detail: [problem] } }
    }
    return failures.shift() ?? { status: 200, body: imageBody(nextImage()) }
  }

  const server = createServer((req, res) => {
    void readBody(req).then(({ text, tooLarge }) => {
      const method = req.method ?? 'GET'
      const path = (req.url ?? '/').split('?')[0] ?? '/'
      const auth = authOf(req.headers.authorization, key)
      const entry: Entry = {
        seq: entries.length + 1,
        method,
        path,
        auth,
        body:
          tooLarge ? null
          : text === '' ? ''
          : checkBody(text).body,
        status: null,
      }
      entries.push(entry)
      res.on('close', () => {
        finish(entry, 'aborted')
        const index = held.findIndex((item) => item.entry === entry)
        if (index >= 0) {
          held.splice(index, 1)
        }
      })
      const waiting = arrivals
      arrivals = []
      waiting.forEach((resolve) => {
        resolve({ ...entry })
      })
      const reply = decide(method, path, auth, tooLarge, text)
      const respond = () => {
        send(entry, res, reply)
      }
      if (holding) {
        held.push({ entry, send: respond })
      } else {
        respond()
      }
    })
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const boundPort = (server.address() as AddressInfo).port

  const doClose = async () => {
    held.splice(0).forEach(({ entry }) => {
      finish(entry, 'aborted')
    })
    server.closeAllConnections()
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve()
      })
    })
  }

  return {
    url: `http://127.0.0.1:${boundPort}`,
    port: boundPort,
    requests: () => entries.map((entry) => ({ ...entry })),
    nextRequest: () =>
      new Promise<FakeRequest>((resolve) => {
        arrivals.push(resolve)
      }),
    hold: () => {
      holding = true
    },
    release: () => {
      holding = false
      held.splice(0).forEach(({ send: sendHeld }) => {
        sendHeld()
      })
    },
    failNext: (status, body) => {
      failures.push({ status, body })
    },
    close: () => (closing ??= doClose()),
  }
}
