import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadProductViews } from './product-views.js'

type Fetch = typeof globalThis.fetch

const jsonResponse = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
const answer = (body: unknown, status = 200) => (() => jsonResponse(body, status)) as unknown as Fetch

const sidecar = (componentType: string) => ({
  default: { kind: 'react', componentType, props: { color: 'fld_color' } },
})
const view = () => ({ default: () => null })

describe('loadProductViews', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('collects the views of a list with two pairs', async () => {
    const modules: Record<string, unknown> = {
      '/a/Color.view.json': sidecar('ct_color'),
      '/a/Color.tsx': view(),
      '/a/Counter.view.json': sidecar('ct_counter'),
      '/a/Counter.tsx': view(),
    }
    const fetch = vi.fn(() =>
      jsonResponse({
        views: [
          { sidecar: '/a/Color.view.json', view: '/a/Color.tsx' },
          { sidecar: '/a/Counter.view.json', view: '/a/Counter.tsx' },
        ],
      }),
    )
    const result = await loadProductViews({
      fetch: fetch as unknown as Fetch,
      load: (url) => Promise.resolve(modules[url]),
    })
    expect(fetch).toHaveBeenCalledWith('/@wishem/product-views.json')
    expect('error' in result).toBe(false)
    expect([...result.views.keys()].sort()).toEqual(['ct_color', 'ct_counter'])
    expect(result.views.get('ct_color')?.sidecar).toBe('Color.view.json')
  })

  it('gives an empty table for an empty list', async () => {
    const result = await loadProductViews({
      fetch: answer({ views: [] }),
      load: () => Promise.reject(new Error('no load')),
    })
    expect(result.views.size).toBe(0)
    expect('error' in result).toBe(false)
  })

  it('gives an empty table for a 404', async () => {
    const result = await loadProductViews({
      fetch: (() => Promise.resolve(new Response('', { status: 404 }))) as unknown as Fetch,
    })
    expect(result.views.size).toBe(0)
    expect('error' in result).toBe(false)
  })

  it('gives an error for a sidecar that is not correct', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const modules: Record<string, unknown> = { '/a/Bad.view.json': { default: 'text' }, '/a/Bad.tsx': view() }
    const result = await loadProductViews({
      fetch: answer({ views: [{ sidecar: '/a/Bad.view.json', view: '/a/Bad.tsx' }] }),
      load: (url) => Promise.resolve(modules[url]),
    })
    expect(result.views.size).toBe(0)
    expect('error' in result && result.error).toBe('The views of the product are not correct.')
    expect(error).toHaveBeenCalledOnce()
    expect(String(error.mock.calls[0]?.[0])).toContain('Bad.view.json')
  })

  it('gives no error when a file does not load: the pair gives a row and the others draw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = await loadProductViews({
      fetch: answer({ views: [{ sidecar: '/a/X.view.json', view: '/a/X.tsx' }] }),
      load: () => Promise.reject(new Error('boom')),
    })
    expect(result.error).toBeUndefined()
    expect(result.views.size).toBe(0)
    expect(result.problems.map((problem) => problem.message)).toEqual(['boom'])
  })

  it('gives an error for an answer that is not a list, a status that is not 404, and a failed request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const wrong = await loadProductViews({ fetch: answer({ views: 3 }) })
    expect('error' in wrong).toBe(true)
    const failed = await loadProductViews({
      fetch: (() => Promise.resolve(new Response('', { status: 500 }))) as unknown as Fetch,
    })
    expect('error' in failed).toBe(true)
    const thrown = await loadProductViews({ fetch: (() => Promise.reject(new Error('offline'))) as unknown as Fetch })
    expect('error' in thrown).toBe(true)
  })

  describe('the pairs that cannot be loaded', () => {
    const FS = '/@fs/tmp/game/views/'
    const FAILED_TEXT = 'The file has an error. See the problems panel.'
    const pair = (name: string, extra: Record<string, unknown> = {}) => ({
      sidecar: `${FS}${name}.view.json`,
      view: `${FS}${name}.tsx`,
      ...extra,
    })
    const modulesOf = (...names: string[]): Record<string, unknown> =>
      Object.fromEntries(
        names.flatMap((name): [string, unknown][] => [
          [`${FS}${name}.view.json`, sidecar(`ct_${name.toLowerCase()}`)],
          [`${FS}${name}.tsx`, view()],
        ]),
      )
    const loader = (modules: Record<string, unknown>, rejects: Record<string, Error> = {}) =>
      vi.fn((url: string) => {
        const error = rejects[url] as Error | undefined
        return error ? Promise.reject(error) : Promise.resolve(modules[url])
      })

    it('gives a failed view and no import of the view file for a pair with failed', async () => {
      const load = loader(modulesOf('Count', 'Other'))
      const result = await loadProductViews({
        fetch: answer({ views: [pair('Count', { failed: true }), pair('Other')] }),
        load,
      })
      expect(load.mock.calls.map((call) => call[0])).toEqual([
        `${FS}Count.view.json`,
        `${FS}Other.view.json`,
        `${FS}Other.tsx`,
      ])
      expect(result.error).toBeUndefined()
      expect([...result.views.keys()].sort()).toEqual(['ct_count', 'ct_other'])
      const failed = result.views.get('ct_count')
      expect(failed?.sidecar).toBe('Count.view.json')
      expect(() => (failed?.view as unknown as () => unknown)()).toThrow(FAILED_TEXT)
      expect(result.problems).toEqual([])
      expect(result.loadFailed.size).toBe(0)
    })

    it('leaves out a pair with failed whose sidecar cannot be imported, with no row', async () => {
      const load = loader(modulesOf('Count', 'Other'), { [`${FS}Count.view.json`]: new Error('syntax') })
      const result = await loadProductViews({
        fetch: answer({ views: [pair('Count', { failed: true }), pair('Other')] }),
        load,
      })
      expect([...result.views.keys()]).toEqual(['ct_other'])
      expect(result.problems).toEqual([])
      expect(result.error).toBeUndefined()
    })

    it('gives a failed view, one row, and the other views for a view file whose import rejects', async () => {
      const load = loader(modulesOf('Count', 'Other'), {
        [`${FS}Count.tsx`]: new Error(`Failed to fetch ${FS}Count.tsx\nstack line`),
      })
      const result = await loadProductViews({
        fetch: answer({ views: [pair('Count'), pair('Other')] }),
        load,
      })
      expect(result.error).toBeUndefined()
      expect([...result.views.keys()].sort()).toEqual(['ct_count', 'ct_other'])
      expect(() => (result.views.get('ct_count')?.view as unknown as () => unknown)()).toThrow(
        `The view file cannot be loaded: Failed to fetch ${FS}Count.tsx`,
      )
      expect(result.problems).toEqual([
        {
          severity: 'error',
          source: 'view',
          file: 'Count.tsx',
          message: `The view file cannot be loaded: Failed to fetch ${FS}Count.tsx`,
          thing: { kind: 'view', view: 'Count.tsx', componentType: 'ct_count', label: 'View Count' },
        },
      ])
      expect([...result.loadFailed]).toEqual([`${FS}Count.tsx`])
    })

    it('leaves out an unmarked pair whose sidecar cannot be imported, with one row', async () => {
      const load = loader(modulesOf('Count', 'Other'), { [`${FS}Count.view.json`]: new Error('bad json\nmore') })
      const result = await loadProductViews({
        fetch: answer({ views: [pair('Count'), pair('Other')] }),
        load,
      })
      expect([...result.views.keys()]).toEqual(['ct_other'])
      expect(result.problems).toEqual([
        {
          severity: 'error',
          source: 'view',
          file: 'Count.view.json',
          message: 'bad json',
          thing: { kind: 'view', view: 'Count.tsx', label: 'View Count' },
        },
      ])
    })

    it('gives error and one row for each file of a ViewCollectionError, with no leading "wishem: "', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const modules = {
        ...modulesOf('Other'),
        [`${FS}One.view.json`]: sidecar('ct_same'),
        [`${FS}One.tsx`]: view(),
        [`${FS}Two.view.json`]: sidecar('ct_same'),
        [`${FS}Two.tsx`]: view(),
      }
      const result = await loadProductViews({
        fetch: answer({ views: [pair('One'), pair('Two'), pair('Other')] }),
        load: loader(modules),
      })
      expect(result.error).toBe('The views of the product are not correct.')
      expect(result.views.size).toBe(0)
      expect(result.problems.map((problem) => [problem.file, problem.message])).toEqual([
        [
          'One.view.json',
          'the sidecars One.view.json and Two.view.json name the same component type ct_same. No view is drawn.',
        ],
        [
          'Two.view.json',
          'the sidecars One.view.json and Two.view.json name the same component type ct_same. No view is drawn.',
        ],
      ])
      expect(result.problems[0]?.thing).toEqual({
        kind: 'view',
        view: 'One.tsx',
        componentType: 'ct_same',
        label: 'View One',
      })
    })

    it('gives one row with the sidecar for a sidecar with no prop map', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const modules = {
        [`${FS}Count.view.json`]: { default: { kind: 'react', componentType: 'ct_count' } },
        [`${FS}Count.tsx`]: view(),
      }
      const result = await loadProductViews({ fetch: answer({ views: [pair('Count')] }), load: loader(modules) })
      expect(result.problems).toHaveLength(1)
      expect(result.problems[0]?.file).toBe('Count.view.json')
      expect(result.problems[0]?.message).toMatch(/^the sidecar Count\.view\.json has no prop map/)
    })

    it('gives one row with no file for a list that is not correct, a status, and a request that fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const row = [
        {
          severity: 'error',
          source: 'view',
          message: 'The list of the product views cannot be read.',
        },
      ]
      expect((await loadProductViews({ fetch: answer({ views: 3 }) })).problems).toEqual(row)
      expect((await loadProductViews({ fetch: answer({}, 500) })).problems).toEqual(row)
      expect(
        (await loadProductViews({ fetch: (() => Promise.reject(new Error('offline'))) as unknown as Fetch })).problems,
      ).toEqual(row)
    })

    it('gives the prefix of the list and no row of a good list', async () => {
      const result = await loadProductViews({
        fetch: answer({ views: [pair('Count')] }),
        load: loader(modulesOf('Count')),
      })
      expect(result.prefix).toBe(FS)
      expect(result.problems).toEqual([])
      expect(result.loadFailed.size).toBe(0)
      const empty = await loadProductViews({ fetch: answer({ views: [] }) })
      expect(empty.prefix).toBeUndefined()
    })

    it('holds no absolute path in a row that the loader writes', async () => {
      const load = loader(modulesOf('Count', 'Other'), {
        [`${FS}Count.tsx`]: new Error('boom'),
        [`${FS}Other.view.json`]: new Error('bad'),
      })
      const result = await loadProductViews({ fetch: answer({ views: [pair('Count'), pair('Other')] }), load })
      expect(result.problems).toHaveLength(2)
      expect(JSON.stringify(result.problems)).not.toContain('/tmp/game')
    })
  })
})
