import { describe, expect, it, vi } from 'vitest'
import type { SaveCodeOutcome } from '@thrashplay/wishem-agent'
import { saveCode } from './save-code.ts'

const ARGS = { target: 'product', path: 'scripts/Count.ts', code: 'new', base: 'old' } as const
const REFUSED = { status: 'refused', text: 'The workbench did not answer.' }
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('saveCode of the page', () => {
  it('posts the four fields as JSON and gives the outcome', async () => {
    const outcome: SaveCodeOutcome = { status: 'saved', seq: 42, problems: [], more: 0 }
    const fetcher = vi.fn<typeof fetch>(() => Promise.resolve(json(outcome)))
    expect(await saveCode(ARGS, fetcher)).toEqual(outcome)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('/@wishem/code/save')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(init?.body as string)).toEqual(ARGS)
  })

  it('gives a changed outcome as it is', async () => {
    const outcome: SaveCodeOutcome = { status: 'changed', text: 'other' }
    expect(await saveCode(ARGS, () => Promise.resolve(json(outcome)))).toEqual(outcome)
  })

  it('refuses for a network fault', async () => {
    expect(await saveCode(ARGS, () => Promise.reject(new TypeError('fetch failed')))).toEqual(REFUSED)
  })

  it.each([403, 404, 405, 400, 413, 500, 201])('refuses for the status %i', async (status) => {
    expect(await saveCode(ARGS, () => Promise.resolve(json({ status: 'saved' }, status)))).toEqual(REFUSED)
  })

  it('refuses for an answer that is not JSON', async () => {
    expect(await saveCode(ARGS, () => Promise.resolve(new Response('<html>', { status: 200 })))).toEqual(REFUSED)
  })
})
