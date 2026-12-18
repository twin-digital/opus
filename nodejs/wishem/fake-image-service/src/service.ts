import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { checkBody } from './check-body.js'
import type { BodyKind } from './check-body.js'
import { FAKE_PNG_BASE64, FAKE_PNG_SIZE, FAKE_PNGS_BASE64 } from './fake-png.js'

export const FAKE_IMAGE_PATH = '/v2/create-image-pixen'
export const FAKE_GENERATE_PATH = '/v2/generate-image-v2'
export const FAKE_EDIT_PATH = '/v2/edit-images-v2'
/**
 * The read of a background job is `<FAKE_JOBS_PATH>/<id>`.
 */
export const FAKE_JOBS_PATH = '/v2/background-jobs'

export const FAKE_ANIMATE_PATH = '/v2/animate-with-text-v3'
export const FAKE_TILESET_PATH = '/v2/create-tileset'
/**
 * The read of a tileset is `GET <FAKE_TILESETS_PATH>/<id>`.
 */
export const FAKE_TILESETS_PATH = '/v2/tilesets'

const IMAGE_PATHS: readonly string[] = [
  FAKE_IMAGE_PATH,
  FAKE_GENERATE_PATH,
  FAKE_EDIT_PATH,
  FAKE_ANIMATE_PATH,
  FAKE_TILESET_PATH,
]

const CORNER_BITS = { NW: 8, NE: 4, SW: 2, SE: 1 } as const
const PATTERNS = 16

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
   * The mode `sequence` gives these PNG files (base64), in order, then starts again, in place of `FAKE_PNGS`.
   */
  readonly files?: readonly string[]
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
   * The pictures of a completed animate job. The default is 4.
   */
  readonly frames?: number
  /**
   * The index of a corner pattern that a tileset leaves out (NW 8, NE 4, SW 2, SE 1; a set bit is upper).
   */
  readonly dropTile?: number
  /**
   * `failed`: each job of an animate or tileset request ends as failed. The default is `completed`.
   */
  readonly jobEnd?: 'completed' | 'failed'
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
  readonly fails: boolean
}

interface Tileset {
  readonly size: { width: number; height: number }
  readonly base64s: readonly (readonly [index: number, base64: string])[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const cornersOf = (index: number) =>
  Object.fromEntries(Object.entries(CORNER_BITS).map(([name, bit]) => [name, (index & bit) === 0 ? 'lower' : 'upper']))

const tilesetBody = ({ size, base64s }: Tileset, id: string) => ({
  tileset: {
    total_tiles: base64s.length,
    tile_size: size,
    tiles: base64s.map(([index, base64]) => ({
      id: `${id}-tile-${index}`,
      name: `pattern-${index}`,
      corners: cornersOf(index),
      image: { type: 'base64', base64, format: 'png' },
    })),
  },
  metadata: {},
})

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

const bodyKindOf = (path: string): BodyKind | undefined =>
  path === FAKE_IMAGE_PATH ? 'image'
  : path === FAKE_ANIMATE_PATH ? 'animate'
  : path === FAKE_TILESET_PATH ? 'tileset'
  : undefined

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
  const {
    key,
    port = 0,
    images = 'same',
    files = FAKE_PNGS_BASE64,
    plain = false,
    job: jobReads,
    pictures = 1,
    frames = 4,
    dropTile,
    jobEnd = 'completed',
    failAt,
    onLog,
  } = options
  if (key === '') {
    throw new Error('The key of the fake image service is empty.')
  }

  const entries: Entry[] = []
  const held: Held[] = []
  const failures: Reply[] = []
  let arrivals: ((entry: FakeRequest) => void)[] = []
  const jobs = new Map<string, Job>()
  const tilesets = new Map<string, Tileset>()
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
    images === 'sequence' ? (files[given++ % files.length] ?? FAKE_PNG_BASE64) : FAKE_PNG_BASE64

  const readJob = (job: Job): Reply => {
    if (job.processing > 0) {
      job.processing--
      return { status: 200, body: { status: 'processing' } }
    }
    if (job.fails) {
      return { status: 200, body: { status: 'failed', error: 'The fake job failed.' } }
    }
    return { status: 200, body: jobBody(job.base64s) }
  }

  const startJob = (base64s: readonly string[], fails: boolean): string => {
    const id = `fake-job-${jobs.size + 1}`
    jobs.set(id, { processing: jobReads ?? 0, base64s, fails })
    return id
  }

  const giveAnimate = (): Reply => {
    const base64s = Array.from({ length: frames }, nextImage)
    return { status: 202, body: { background_job_id: startJob(base64s, jobEnd === 'failed') } }
  }

  const giveTileset = (body: unknown): Reply => {
    const size = isRecord(body) && isRecord(body.tile_size) ? body.tile_size : {}
    const tiles = Array.from({ length: PATTERNS }, (_, index) => [index, nextImage()] as const).filter(
      ([index]) => index !== dropTile,
    )
    const tilesetId = `fake-tileset-${tilesets.size + 1}`
    tilesets.set(tilesetId, {
      size: {
        width: typeof size.width === 'number' ? size.width : 32,
        height: typeof size.height === 'number' ? size.height : 32,
      },
      base64s: tiles,
    })
    return {
      status: 202,
      body: { background_job_id: startJob([], jobEnd === 'failed'), tileset_id: tilesetId },
    }
  }

  const giveImage = (): Reply => {
    const base64 = nextImage()
    if (jobReads === undefined) {
      return { status: 200, body: imageBody(base64, plain) }
    }
    const id = `fake-job-${jobs.size + 1}`
    const base64s = [base64, ...Array.from({ length: pictures - 1 }, nextImage)]
    jobs.set(id, { processing: jobReads, base64s, fails: false })
    return { status: 202, body: { background_job_id: id } }
  }

  const answer = (path: string, text: string, job: Job | undefined, tileset: unknown): Reply => {
    if (job) {
      return readJob(job)
    }
    if (tileset) {
      return { status: 200, body: tileset }
    }
    if (path === FAKE_ANIMATE_PATH) {
      return giveAnimate()
    }
    return path === FAKE_TILESET_PATH ? giveTileset(checkBody(text).body) : giveImage()
  }

  const decide = ({ seq, method, path, auth }: Entry, tooLarge: boolean, text: string): Reply => {
    const jobId = path.startsWith(`${FAKE_JOBS_PATH}/`) ? path.slice(FAKE_JOBS_PATH.length + 1) : undefined
    const tilesetId = path.startsWith(`${FAKE_TILESETS_PATH}/`) ? path.slice(FAKE_TILESETS_PATH.length + 1) : undefined
    const isRead = jobId !== undefined || tilesetId !== undefined
    if (!isRead && !IMAGE_PATHS.includes(path)) {
      return { status: 404, body: { detail: 'Not Found' } }
    }
    if (method !== (isRead ? 'GET' : 'POST')) {
      return { status: 405, body: { detail: 'Method Not Allowed' } }
    }
    if (tooLarge) {
      return { status: 413, body: { detail: 'Request too large' }, close: true }
    }
    if (auth !== 'ok') {
      return { status: 401, body: { detail: 'Invalid API token' } }
    }
    const problem = bodyKindOf(path) ? checkBody(text, bodyKindOf(path)).problem : null
    if (problem) {
      return { status: 422, body: { detail: [problem] } }
    }
    const job = jobId === undefined ? undefined : jobs.get(jobId)
    const tileset = tilesetId === undefined ? undefined : tilesets.get(tilesetId)
    if ((jobId !== undefined && !job) || (tilesetId !== undefined && !tileset)) {
      return { status: 404, body: { detail: 'Not Found' } }
    }
    // no `detail`, as a server error of the service
    const failure = seq === failAt ? { status: 500, body: {} } : failures.shift()
    return failure ?? answer(path, text, job, tileset && tilesetId ? tilesetBody(tileset, tilesetId) : undefined)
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
