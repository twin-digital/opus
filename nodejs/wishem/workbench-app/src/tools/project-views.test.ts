import type { ViewProps } from '@thrashplay/wishem-renderer-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadProjectViews } from './project-views.js'

type Fetch = typeof globalThis.fetch

const LIST_URL = '/@wishem/workbench-views.json'
const jsonResponse = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
const answer = (body: unknown, status = 200) => vi.fn(() => jsonResponse(body, status)) as unknown as Fetch

const sidecar = (componentType: string, props: unknown = { text: 'fld_text' }) => ({
  default: { kind: 'react', componentType, props },
})
const view = () => ({ default: () => null })

const entry = (name: string) => ({ sidecar: `/@fs/p/${name}.view.json`, view: `/@fs/p/${name}.tsx` })
const modulesOf = (record: Record<string, unknown>) => (url: string) => {
  const found = record[url]
  return found instanceof Error ? Promise.reject(found) : Promise.resolve(found)
}

/**
 * Calls a failed view; it throws the message.
 */
const messageOf = (table: Awaited<ReturnType<typeof loadProjectViews>>, type: string): string => {
  const draw = table.views.get(type)?.view
  try {
    ;(draw as ((props: ViewProps) => unknown) | undefined)?.({} as ViewProps)
  } catch (error) {
    return (error as Error).message
  }
  return ''
}

describe('loadProjectViews', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('gives an empty table for a 404 and for an empty list', async () => {
    const missing = await loadProjectViews({
      fetch: (() => Promise.resolve(new Response('', { status: 404 }))) as unknown as Fetch,
    })
    expect(missing.views.size).toBe(0)
    expect(missing.failed.size).toBe(0)
    const fetch = answer({ views: [] })
    const empty = await loadProjectViews({ fetch, load: () => Promise.reject(new Error('no load')) })
    expect(fetch).toHaveBeenCalledWith(LIST_URL)
    expect(empty.views.size).toBe(0)
    expect(empty.failed.size).toBe(0)
  })

  it('collects a good pair and leaves failed empty', async () => {
    const modules = { '/@fs/p/Note.view.json': sidecar('ct_note'), '/@fs/p/Note.tsx': view() }
    const result = await loadProjectViews({ fetch: answer({ views: [entry('Note')] }), load: modulesOf(modules) })
    expect([...result.views.keys()]).toEqual(['ct_note'])
    expect(result.views.get('ct_note')?.sidecar).toBe('Note.view.json')
    expect(result.failed.size).toBe(0)
  })

  it('gives a failed entry for a view file that does not import', async () => {
    const modules = { '/@fs/p/Note.view.json': sidecar('ct_note'), '/@fs/p/Note.tsx': new Error('cannot resolve x') }
    const result = await loadProjectViews({ fetch: answer({ views: [entry('Note')] }), load: modulesOf(modules) })
    expect(result.views.get('ct_note')?.sidecar).toBe('Note.view.json')
    expect(result.views.get('ct_note')?.props).toEqual({})
    expect(messageOf(result, 'ct_note')).toContain('cannot resolve x')
    expect([...result.failed].sort()).toEqual(['/@fs/p/Note.tsx', '/@fs/p/Note.view.json'])
  })

  it('gives a failed entry with the problem for a null view', async () => {
    const modules = { '/@fs/p/Lamp.view.json': sidecar('ct_lamp') }
    const result = await loadProjectViews({
      fetch: answer({ views: [{ sidecar: '/@fs/p/Lamp.view.json', view: null, problem: 'Lamp.tsx is missing' }] }),
      load: modulesOf(modules),
    })
    expect(messageOf(result, 'ct_lamp')).toContain('Lamp.tsx is missing')
    expect([...result.failed]).toEqual(['/@fs/p/Lamp.view.json'])
  })

  it('gives a failed entry for a view file with no default export', async () => {
    const modules = { '/@fs/p/Note.view.json': sidecar('ct_note'), '/@fs/p/Note.tsx': {} }
    const result = await loadProjectViews({ fetch: answer({ views: [entry('Note')] }), load: modulesOf(modules) })
    expect(messageOf(result, 'ct_note')).toContain('Note.tsx')
    expect(result.failed.has('/@fs/p/Note.tsx')).toBe(true)
  })

  it('gives a failed entry for a sidecar with no prop map', async () => {
    const modules = {
      '/@fs/p/Note.view.json': { default: { kind: 'react', componentType: 'ct_note' } },
      '/@fs/p/Note.tsx': view(),
    }
    const result = await loadProjectViews({ fetch: answer({ views: [entry('Note')] }), load: modulesOf(modules) })
    expect(messageOf(result, 'ct_note')).toContain('no prop map')
    expect(result.failed.has('/@fs/p/Note.view.json')).toBe(true)
  })

  it('writes one console error and gives no entry for a sidecar with no component type', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const modules = {
      '/@fs/p/Odd.view.json': { default: { kind: 'react' } },
      '/@fs/p/Odd.tsx': view(),
      '/@fs/p/Note.view.json': sidecar('ct_note'),
      '/@fs/p/Note.tsx': view(),
    }
    const result = await loadProjectViews({
      fetch: answer({ views: [entry('Note'), entry('Odd')] }),
      load: modulesOf(modules),
    })
    expect([...result.views.keys()]).toEqual(['ct_note'])
    expect(error).toHaveBeenCalledOnce()
    expect(String(error.mock.calls[0]?.[0])).toContain('Odd.view.json')
  })

  it('gives one failed entry that names both sidecars for two pairs of one type', async () => {
    const modules = {
      '/@fs/p/Memo.view.json': sidecar('ct_note'),
      '/@fs/p/Memo.tsx': view(),
      '/@fs/p/Note.view.json': sidecar('ct_note'),
      '/@fs/p/Note.tsx': view(),
    }
    const result = await loadProjectViews({
      fetch: answer({ views: [entry('Memo'), entry('Note')] }),
      load: modulesOf(modules),
    })
    expect(result.views.size).toBe(1)
    const message = messageOf(result, 'ct_note')
    expect(message).toContain('Memo.view.json')
    expect(message).toContain('Note.view.json')
    expect(message).toContain('ct_note')
    expect(result.failed.has('/@fs/p/Memo.view.json')).toBe(true)
    expect(result.failed.has('/@fs/p/Note.view.json')).toBe(true)
  })

  it('leaves the other pairs whole when one pair fails', async () => {
    const modules = {
      '/@fs/p/Bad.view.json': sidecar('ct_bad'),
      '/@fs/p/Bad.tsx': new Error('boom'),
      '/@fs/p/Good.view.json': sidecar('ct_good'),
      '/@fs/p/Good.tsx': view(),
    }
    const result = await loadProjectViews({
      fetch: answer({ views: [entry('Bad'), entry('Good')] }),
      load: modulesOf(modules),
    })
    expect([...result.views.keys()].sort()).toEqual(['ct_bad', 'ct_good'])
    expect(messageOf(result, 'ct_good')).toBe('')
    expect(messageOf(result, 'ct_bad')).toContain('boom')
    expect([...result.failed].every((path) => path.includes('Bad'))).toBe(true)
  })

  it('gives an empty table and a console error when the list is not correct', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = await loadProjectViews({ fetch: answer({ views: 3 }) })
    expect(result.views.size).toBe(0)
    expect(error).toHaveBeenCalledOnce()
    const refused = await loadProjectViews({ fetch: answer({}, 500) })
    expect(refused.views.size).toBe(0)
  })
})
