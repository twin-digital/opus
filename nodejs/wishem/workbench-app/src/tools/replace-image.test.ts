// The waits: each test ends in less than 100 ms.
import type { SetFieldPayload } from '@thrashplay/wishem-core'
import { describe, expect, it, vi } from 'vitest'
import type { ChangeOutcome } from '../components/FieldRow.js'
import { replaceImage } from './replace-image.js'

const HASH = `sha256-${'c'.repeat(64)}`
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]
const file = (bytes: number[], name = 'gold.png') => new File([new Uint8Array(bytes)], name)

const target = { component: 'c_1', field: 'fld_1', accept: ['image/*'] }

const setup = (status = 200, outcome: ChangeOutcome = { saved: true }) => {
  const fetch = vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(status === 200 ? { hash: HASH } : {}), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  )
  const send = vi.fn((_change: { operation: 'set-field'; payload: SetFieldPayload }) => Promise.resolve(outcome))
  return { fetch, send }
}

describe('replaceImage', () => {
  it('uploads a PNG once and sends one set-field with the hash', async () => {
    const { fetch, send } = setup()
    expect(await replaceImage(file(PNG), target, send, { fetch })).toEqual({ saved: true })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith({
      operation: 'set-field',
      payload: { component: 'c_1', field: 'fld_1', value: HASH },
    })
  })

  it('refuses an empty file with no upload', async () => {
    const { fetch, send } = setup()
    expect(await replaceImage(file([]), target, send, { fetch })).toEqual({
      saved: false,
      reason: 'The file is empty.',
    })
    expect(fetch).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses a GIF with no upload', async () => {
    const { fetch, send } = setup()
    expect(await replaceImage(file(GIF, 'a.gif'), target, send, { fetch })).toEqual({
      saved: false,
      reason: 'The file is not a PNG, JPEG, or WebP image.',
    })
    expect(fetch).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses a JPEG for a field that accepts only image/png', async () => {
    const { fetch, send } = setup()
    const outcome = await replaceImage(file(JPEG, 'gold.jpg'), { ...target, accept: ['image/png'] }, send, { fetch })
    expect(outcome).toEqual({ saved: false, reason: 'The field accepts only image/png files.' })
    expect(fetch).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('names two accepted types in the reason', async () => {
    const { fetch, send } = setup()
    const jpeg = await replaceImage(file(JPEG), { ...target, accept: ['image/png', 'image/webp'] }, send, { fetch })
    expect(jpeg).toEqual({ saved: false, reason: 'The field accepts only image/png and image/webp files.' })
  })

  it('gives the text of the upload for a status 503 and sends no input', async () => {
    const { fetch, send } = setup(503)
    expect(await replaceImage(file(PNG), target, send, { fetch })).toEqual({
      saved: false,
      reason: 'The workbench does not run. Start it, and try again.',
    })
    expect(send).not.toHaveBeenCalled()
  })

  it('gives the reason of a refused set-field', async () => {
    const { fetch, send } = setup(200, { saved: false, reason: 'The value is not accepted.' })
    expect(await replaceImage(file(PNG), target, send, { fetch })).toEqual({
      saved: false,
      reason: 'The value is not accepted.',
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
