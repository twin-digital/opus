import type { PngImage, TaskBytes, TaskFetch, TaskSignal } from '@thrashplay/wishem-scripts'

declare const atob: (text: string) => string
declare const btoa: (text: string) => string
declare const setTimeout: (callback: () => void, ms: number) => number
declare const clearTimeout: (timer: number) => void

/**
 * The part of the context of a stage that the requests use.
 */
export interface Service {
  readonly bytes: TaskBytes
  readonly fetch: TaskFetch
  readonly signal: TaskSignal
  readonly png: { decode(data: Uint8Array): PngImage }
}

export interface Size {
  readonly width: number
  readonly height: number
}

export interface Request {
  readonly endpoint: string
  readonly body: object
}

/**
 * What one answer of the service gives.
 */
export interface Answer {
  readonly pictures: readonly Uint8Array[]
  /**
   * The price in US dollars, when the answer gives one.
   */
  readonly usd?: number
}

const JOB_WAIT_MS = 5000

/**
 * The part of the signal that the wait uses. A project that does not declare `AbortSignal` types it without these.
 */
interface Listening {
  addEventListener(type: 'abort', listener: () => void): void
  removeEventListener(type: 'abort', listener: () => void): void
}

const SIZE_PROBLEM =
  'The size is not valid: each side is from 32 to 400 and a multiple of 4, and the area is at most 65,536 pixels.'

/**
 * The size of the settings, 64 by 64 when it is empty. Throws for a size that the service does not take.
 */
export const sizeOf = ({ width = 64, height = 64 }: { width?: number; height?: number }): Size => {
  const isSide = (side: number) => side >= 32 && side <= 400 && side % 4 === 0
  if (!isSide(width) || !isSide(height) || width * height > 65_536) {
    throw new Error(SIZE_PROBLEM)
  }
  return { width, height }
}

/**
 * The bytes of a picture of the stage as the service takes them, and their size.
 */
export const pictureOf = async ({ bytes, png }: Service, hash: string) => {
  const data = await bytes.get(hash)
  if (data === undefined) {
    throw new Error(`The picture ${hash} is not in the byte storage.`)
  }
  const { width, height } = png.decode(data)
  let binary = ''
  for (const byte of data) {
    binary += String.fromCharCode(byte)
  }
  return { image: { type: 'base64', base64: btoa(binary), format: 'png' }, size: { width, height } }
}

export type SentPicture = Awaited<ReturnType<typeof pictureOf>>

export type Reference = SentPicture & { readonly usage_description: string }

interface Wanted {
  readonly description: string
  readonly size: Size
  readonly transparent: boolean
  readonly references: readonly Reference[]
  /**
   * The pictures of a refine.
   */
  readonly edits?: readonly SentPicture[]
}

/**
 * The request for new pictures, for new pictures with references, or for an edit of pictures. An edit sends no
 * reference: `edit-images-v2` takes none.
 */
export const requestOf = ({ description, size, transparent, references, edits }: Wanted): Request => {
  const body = { description, image_size: size, no_background: transparent }
  const referred = references.length === 0 ? {} : { reference_images: references }
  if (edits !== undefined) {
    return {
      endpoint: 'edit-images-v2',
      body: {
        method: 'edit_with_text',
        ...body,
        edit_images: edits.map(({ image, size: { width, height } }) => ({ image, width, height })),
      },
    }
  }
  return {
    endpoint: references.length === 0 ? 'create-image-pixen' : 'generate-image-v2',
    body: { ...body, ...referred },
  }
}

interface Body {
  readonly detail?: unknown
  readonly background_job_id?: unknown
  readonly status?: unknown
  readonly usage?: { readonly type?: unknown; readonly usd?: unknown }
  readonly image?: { readonly base64?: unknown }
  readonly images?: readonly { readonly base64?: unknown }[]
  readonly last_response?: {
    readonly images?: readonly { readonly base64?: unknown }[]
    readonly usage_cost_usd?: unknown
  }
}

const bodyOf = async (response: Awaited<ReturnType<TaskFetch>>): Promise<Body> => {
  const body = (await response.json().catch(() => undefined)) as Body | undefined
  if (!response.ok) {
    const detail = body?.detail
    const text = typeof detail === 'string' ? detail : JSON.stringify(detail)
    throw new Error(`The service answered ${response.status}${detail === undefined ? '.' : `: ${text}`}`)
  }
  return body ?? {}
}

/**
 * Takes a `data:` URL and plain base64.
 */
const decode = (base64: string): Uint8Array =>
  Uint8Array.from(atob(base64.slice(base64.indexOf(',') + 1)), (char) => char.charCodeAt(0))

const answerOf = ({ image, images, last_response: job, usage }: Body): Answer => {
  const all = [...(image === undefined ? [] : [image]), ...(images ?? []), ...(job?.images ?? [])]
  const pictures = all.flatMap(({ base64 }) => (typeof base64 === 'string' ? [decode(base64)] : []))
  if (pictures.length === 0) {
    throw new Error('The answer of the service holds no picture.')
  }
  const usd =
    usage?.type === 'usd' && typeof usage.usd === 'number' ? usage.usd
    : typeof job?.usage_cost_usd === 'number' ? job.usage_cost_usd
    : undefined
  return { pictures, ...(usd === undefined ? {} : { usd }) }
}

/**
 * Waits for the next read of a job. A stop and the time limit end the wait.
 */
const wait = (signal: TaskSignal): Promise<void> =>
  new Promise((resolve) => {
    const listening = signal as unknown as Listening
    const done = () => {
      clearTimeout(timer)
      listening.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, JOB_WAIT_MS)
    listening.addEventListener('abort', done)
  })

/**
 * Sends one request, and waits for its background job. `progress` is called before each request to the service.
 */
export const send = async (
  { fetch, signal }: Service,
  { base, key, target }: { base: string; key: string; target?: string | undefined },
  { endpoint, body }: Request,
  progress: () => void,
): Promise<Answer> => {
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  progress()
  const first = await bodyOf(
    await fetch(`${base}/${endpoint}`, {
      method: 'POST',
      headers: target === undefined ? headers : { ...headers, 'x-wishem-target': target },
      body: JSON.stringify(body),
    }),
  )
  const job = first.background_job_id
  if (typeof job !== 'string') {
    return answerOf(first)
  }
  for (;;) {
    await wait(signal)
    progress()
    const read = await bodyOf(await fetch(`${base}/background-jobs/${job}`, { headers }))
    if (read.status === 'completed') {
      return answerOf(read)
    }
    if (read.status === 'failed') {
      throw new Error('The background job failed.')
    }
  }
}
