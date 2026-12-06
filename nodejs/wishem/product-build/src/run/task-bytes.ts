import type { ReadBytes } from '@thrashplay/wishem-construct-manager/product-construct'
import { normalizeMediaType } from '@thrashplay/wishem-core'
import type { ByteEntry } from '@thrashplay/wishem-core'
import { contentHash } from '@thrashplay/wishem-host-nodejs/content-hash'
import type { TaskRunner } from '@thrashplay/wishem-update'

/**
 * The bytes that the tasks of a build put. They stay in memory for the life of the process and no file holds them.
 * The task process of `run.mjs` reaches them through the messages `task-bytes-put` and `task-bytes-get`.
 */
export interface TaskBytesStore {
  /**
   * The bytes of a hash that a task put, or `undefined`.
   */
  read(hash: string): Uint8Array | undefined
  /**
   * Gives the runner that adds the entries, and the reader of the other bytes of the build.
   */
  attach(runner: TaskRunner, fallback: ReadBytes): void
  /**
   * Gives the answer to a message `task-bytes-put` or `task-bytes-get` of the parent, as `task-bytes-answer`.
   * Gives `undefined` for each other message.
   */
  answer(message: unknown): Promise<object | undefined>
}

interface Attached {
  runner: TaskRunner
  fallback: ReadBytes
}

const OCTET_STREAM = 'application/octet-stream'

/**
 * The entry of bytes that a task put: the size and the media type of the task. The bundle holds no image reader.
 */
const describePut = (data: Uint8Array, mediaType: string): ByteEntry => ({
  mediaType: normalizeMediaType(mediaType) ?? OCTET_STREAM,
  size: data.length,
})

const objectOf = (message: unknown): Record<string, unknown> =>
  (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>

/**
 * Makes the memory store of the bytes of the tasks of a build.
 */
export const createTaskBytes = (): TaskBytesStore => {
  const memory = new Map<string, Uint8Array>()
  let ready: (attached: Attached) => void = () => undefined
  const attached = new Promise<Attached>((resolve) => {
    ready = resolve
  })

  const put = async (base64: string, mediaType: string): Promise<string> => {
    const { runner } = await attached
    const data = new Uint8Array(Buffer.from(base64, 'base64'))
    const hash = contentHash(data)
    const held = memory.has(hash)
    memory.set(hash, data)
    try {
      await runner.addBytes({ hash, ...describePut(data, mediaType) })
    } catch (error) {
      if (!held) {
        memory.delete(hash)
      }
      throw error
    }
    return hash
  }

  const get = async (hash: string): Promise<string | undefined> => {
    const { fallback } = await attached
    const data = memory.get(hash) ?? (await fallback(hash))
    return data === undefined ? undefined : Buffer.from(data).toString('base64')
  }

  return {
    read: (hash) => memory.get(hash),
    attach: (runner, fallback) => {
      ready({ runner, fallback })
    },
    answer: async (message) => {
      const item = objectOf(message)
      const request = item.request
      if (typeof request !== 'number') {
        return undefined
      }
      try {
        if (item.t === 'task-bytes-put' && typeof item.base64 === 'string' && typeof item.mediaType === 'string') {
          return { t: 'task-bytes-answer', request, hash: await put(item.base64, item.mediaType) }
        }
        if (item.t === 'task-bytes-get' && typeof item.hash === 'string') {
          const base64 = await get(item.hash)
          return { t: 'task-bytes-answer', request, ...(base64 === undefined ? {} : { base64 }) }
        }
      } catch (error) {
        return { t: 'task-bytes-answer', request, error: error instanceof Error ? error.message : String(error) }
      }
      return undefined
    },
  }
}
