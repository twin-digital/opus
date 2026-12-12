import { isBytesHash } from '@thrashplay/wishem-core'
import type { ImportType } from './import-type.js'

/**
 * The most bytes of a file that the page imports: 32 MiB.
 */
export const MAX_IMPORT_BYTES = 33_554_432

export type UploadResult = { ok: true; hash: string } | { ok: false; text: string }

export interface UploadOptions {
  /**
   * The end of the product panel.
   */
  signal?: AbortSignal
  /**
   * Default: 60 000.
   */
  timeoutMs?: number
  /**
   * Default: the `fetch` of the page.
   */
  fetch?: typeof globalThis.fetch
}

const TEXTS: Readonly<Record<number, string>> = {
  415: 'The file is not a PNG, JPEG, WebP, OGG, MP3, or WAV file of its type, or the image is too large.',
  413: 'The file has more than 32 MiB.',
  400: 'The file name cannot be used.',
  408: 'The upload took too long. Try again.',
  429: 'The workbench imports other files. Try again.',
  503: 'The workbench does not run. Start it, and try again.',
}
const GENERAL = 'The workbench did not import the file.'
const ENDED = 'The connection to the workbench ended. Try again.'

/**
 * The text of a file that the page does not send, or `undefined`.
 */
export const fileProblem = (file: File): string | undefined =>
  file.size === 0 ? 'The file is empty.'
  : file.size > MAX_IMPORT_BYTES ? 'The file has more than 32 MiB.'
  : undefined

/**
 * Posts a file with its media type to `POST /import`. Never rejects.
 *
 * The answer is correct when its status is 200 and its body holds a content hash.
 */
export const uploadFile = async (
  file: File,
  mediaType: ImportType,
  options: UploadOptions = {},
): Promise<UploadResult> => {
  const { signal, timeoutMs = 60_000, fetch = globalThis.fetch.bind(globalThis) } = options
  const limit = AbortSignal.timeout(timeoutMs)
  try {
    const response = await fetch(`/import?name=${encodeURIComponent(file.name.toWellFormed())}`, {
      method: 'POST',
      headers: { 'Content-Type': mediaType },
      body: file,
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    })
    if (response.status !== 200) {
      return { ok: false, text: TEXTS[response.status] ?? GENERAL }
    }
    const body = (await response.json().catch(() => null)) as { hash?: unknown } | null
    return isBytesHash(body?.hash) ? { ok: true, hash: body.hash } : { ok: false, text: GENERAL }
  } catch {
    return { ok: false, text: limit.aborted && !signal?.aborted ? TEXTS[408] : ENDED }
  }
}
