// @vitest-environment node
import { createHash } from 'node:crypto'
import type { TaskRunner } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import { createTaskBytes } from './task-bytes.js'

const DATA = new Uint8Array([1, 2, 3])
const HASH = `sha256-${createHash('sha256').update(DATA).digest('hex')}`
const base64 = (data: Uint8Array) => Buffer.from(data).toString('base64')

const runner = (fail?: string) => {
  const added: unknown[] = []
  const value: TaskRunner = {
    addBytes: (payload) => {
      added.push(payload)
      return fail === undefined ? Promise.resolve() : Promise.reject(new Error(fail))
    },
    close: () => undefined,
  }
  return { added, value }
}

const none = () => Promise.resolve(undefined)

describe('the memory store of the bytes of the tasks', () => {
  it('keeps the bytes, adds the entry, and answers with the hash', async () => {
    const store = createTaskBytes()
    const { added, value } = runner()
    store.attach(value, none)

    const answer = await store.answer({
      t: 'task-bytes-put',
      request: 4,
      base64: base64(DATA),
      mediaType: 'text/plain',
    })

    expect(answer).toEqual({ t: 'task-bytes-answer', request: 4, hash: HASH })
    expect(added).toEqual([{ hash: HASH, mediaType: 'text/plain', size: 3 }])
    expect(store.read(HASH)).toEqual(DATA)
  })

  it('describes the bytes with the size and the normalized media type of the task, and no image size', async () => {
    const store = createTaskBytes()
    const { added, value } = runner()
    store.attach(value, none)

    await store.answer({ t: 'task-bytes-put', request: 1, base64: base64(DATA), mediaType: 'Image/PNG; x=1' })
    await store.answer({ t: 'task-bytes-put', request: 2, base64: base64(new Uint8Array([5])), mediaType: 'no type' })

    expect(added).toEqual([
      { hash: HASH, mediaType: 'image/png', size: 3 },
      expect.objectContaining({ mediaType: 'application/octet-stream', size: 1 }),
    ])
  })

  it('waits for the runner before it answers a put', async () => {
    const store = createTaskBytes()
    const { added, value } = runner()

    const pending = store.answer({ t: 'task-bytes-put', request: 1, base64: base64(DATA), mediaType: 'text/plain' })
    expect(added).toEqual([])
    store.attach(value, none)

    expect(await pending).toMatchObject({ hash: HASH })
    expect(added).toHaveLength(1)
  })

  it('gives the error of the runner and forgets the bytes', async () => {
    const store = createTaskBytes()
    store.attach(runner('The hub refused the entry.').value, none)

    const answer = await store.answer({
      t: 'task-bytes-put',
      request: 2,
      base64: base64(DATA),
      mediaType: 'text/plain',
    })

    expect(answer).toEqual({ t: 'task-bytes-answer', request: 2, error: 'The hub refused the entry.' })
    expect(store.read(HASH)).toBeUndefined()
  })

  it('answers a get with the bytes of the memory first, then with the bytes of the other reader', async () => {
    const store = createTaskBytes()
    store.attach(runner().value, (hash) => Promise.resolve(hash === 'sha256-file' ? new Uint8Array([9]) : undefined))
    await store.answer({ t: 'task-bytes-put', request: 1, base64: base64(DATA), mediaType: 'text/plain' })

    expect(await store.answer({ t: 'task-bytes-get', request: 2, hash: HASH })).toEqual({
      t: 'task-bytes-answer',
      request: 2,
      base64: base64(DATA),
    })
    expect(await store.answer({ t: 'task-bytes-get', request: 3, hash: 'sha256-file' })).toEqual({
      t: 'task-bytes-answer',
      request: 3,
      base64: base64(new Uint8Array([9])),
    })
    expect(await store.answer({ t: 'task-bytes-get', request: 4, hash: 'sha256-none' })).toEqual({
      t: 'task-bytes-answer',
      request: 4,
    })
  })

  it('answers the error of the other reader to a get', async () => {
    const store = createTaskBytes()
    store.attach(runner().value, () => Promise.reject(new Error('cannot read')))

    expect(await store.answer({ t: 'task-bytes-get', request: 5, hash: 'sha256-x' })).toEqual({
      t: 'task-bytes-answer',
      request: 5,
      error: 'cannot read',
    })
  })

  it('gives no answer for a message that is not a request of bytes', async () => {
    const store = createTaskBytes()
    store.attach(runner().value, none)

    expect(await store.answer({ t: 'task-done', task: 1 })).toBeUndefined()
    expect(await store.answer({ t: 'task-bytes-put', base64: 'AQ==', mediaType: 'x' })).toBeUndefined()
    expect(await store.answer({ t: 'task-bytes-put', request: 1, mediaType: 'x' })).toBeUndefined()
    expect(await store.answer('text')).toBeUndefined()
    expect(await store.answer(null)).toBeUndefined()
  })
})
