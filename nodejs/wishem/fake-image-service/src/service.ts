import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { checkBody } from './check-body.js'
import { FAKE_PNG_BASE64, FAKE_PNG_SIZE, FAKE_PNGS_BASE64 } from './fake-png.js'

export const FAKE_IMAGE_PATH = '/v2/create-image-pixen'
export const FAKE_GENERATE_PATH = '/v2/generate-image-v2'
export const FAKE_EDIT_PATH = '/v2/edit-images-v2'
/**
 * The read of a background job is `<FAKE_JOBS_PATH>/<id>`.
 */
export const FAKE_JOBS_PATH = '/v2/background-jobs'

const IMAGE_PATHS: readonly string[] = [FAKE_IMAGE_PATH, FAKE_GENERATE_PATH, FAKE_EDIT_PATH]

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
   * The mode `plain`: a picture is plain base64 with `format`, not a `data:` URL.
   */
  readonly plain?: boolean
  /**
   * The mode `job`: an image request gets 202 with `background_job_id`. The job is `processing`
   * for this number of reads, then `completed` with the picture.
   */
  readonly job?: number
  /**
   * The mode `job`: a completed job holds this number of pictures, from the files of `images`. The default is 1.
   */
  readonly pictures?: number
  /**
   * The mode `fail-at`: the request with this `seq` gets 500, when it passes the checks.
   */
  readonly failAt?: number
  /**
   * The mode `hold`: the service starts as after `hold()`.
   */
  readonly hold?: boolean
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

const USAGE = { type: 'usd', usd: 0.08 }

const imageBody = (base64: string, plain: boolean) => ({
  usage: USAGE,
  image:
    plain ? { type: 'base64', base64, format: 'png' } : { type: 'base64', base64: `data:image/png;base64,${base64}` },
})

interface Job {
  processing: number
  readonly base64s: readonly string[]
}

/**
 * A completed job as the real service gives it: `usage` at the top, and the pictures in `last_response.images`.
 */
const jobBody = (base64s: readonly string[]) => ({
  status: 'completed',
  usage: USAGE,
  last_response: {
    images: base64s.map((base64) => ({
      type: 'base64',
      width: FAKE_PNG_SIZE.width,
      height: FAKE_PNG_SIZE.height,
      base64,
    })),
  },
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
  const { key, port = 0, images = 'same', plain = false, job: jobReads, pictures = 1, failAt, onLog } = options
  if (key === '') {
    throw new Error('The key of the fake image service is empty.')
  }

  const entries: Entry[] = []
  const held: Held[] = []
  const failures: Reply[] = []
  let arrivals: ((entry: FakeRequest) => void)[] = []
  const jobs = new Map<string, Job>()
  let holding = options.hold ?? false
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

  const readJob = (job: Job): Reply => {
    if (job.processing > 0) {
      job.processing--
      return { status: 200, body: { status: 'processing' } }
    }
    return { status: 200, body: jobBody(job.base64s) }
  }

  const giveImage = (): Reply => {
    const base64 = nextImage()
    if (jobReads === undefined) {
      return { status: 200, body: imageBody(base64, plain) }
    }
    const id = `fake-job-${jobs.size + 1}`
    const base64s = [base64, ...Array.from({ length: pictures - 1 }, nextImage)]
    jobs.set(id, { processing: jobReads, base64s })
    return { status: 202, body: { background_job_id: id } }
  }

  const decide = ({ seq, method, path, auth }: Entry, tooLarge: boolean, text: string): Reply => {
    const jobId = path.startsWith(`${FAKE_JOBS_PATH}/`) ? path.slice(FAKE_JOBS_PATH.length + 1) : undefined
    if (jobId === undefined && !IMAGE_PATHS.includes(path)) {
      return { status: 404, body: { detail: 'Not Found' } }
    }
    if (method !== (jobId === undefined ? 'POST' : 'GET')) {
      return { status: 405, body: { detail: 'Method Not Allowed' } }
    }
    if (tooLarge) {
      return { status: 413, body: { detail: 'Request too large' }, close: true }
    }
    if (auth !== 'ok') {
      return { status: 401, body: { detail: 'Invalid API token' } }
    }
    const problem = path === FAKE_IMAGE_PATH ? checkBody(text).problem : null
    if (problem) {
      return { status: 422, body: { detail: [problem] } }
    }
    const job = jobId === undefined ? undefined : jobs.get(jobId)
    if (jobId !== undefined && !job) {
      return { status: 404, body: { detail: 'Not Found' } }
    }
    // no `detail`, as a server error of the service
    const failure = seq === failAt ? { status: 500, body: {} } : failures.shift()
    return failure ?? (job ? readJob(job) : giveImage())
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
      const reply = decide(entry, tooLarge, text)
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
