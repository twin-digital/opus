import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { collectViews } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { createViewFailures, type ViewFailure } from '../view-failures.js'
import type { ProductViews } from './product-views.js'
import { useViewProblems, viewProblemRows } from './view-problems.js'

const CT_COUNTER = 'ct_6af38bd9-0000-4000-8000-000000000001'
const ORIGIN = 'http://localhost:5173'
const PREFIX = '/@fs/tmp/game/views/'

const model: Model = {
  assets: [],
  definitions: [{ id: CT_COUNTER, label: 'Counter', fields: [] }],
  entities: [],
}

const sidecar = (componentType: string, props: Record<string, string> = {}) => ({
  default: { kind: 'react', componentType, props },
})

const tableOf = (...sources: { name: string; type: string }[]) =>
  collectViews(
    Object.fromEntries(sources.map(({ name, type }) => [`./${name}.view.json`, sidecar(type)])),
    Object.fromEntries(sources.map(({ name }) => [`./${name}.tsx`, { default: () => null }])),
  )

const productViews = (overrides: Partial<ProductViews> = {}): ProductViews => ({
  views: tableOf(),
  problems: [],
  prefix: PREFIX,
  loadFailed: new Set(),
  ...overrides,
})

const failure = (message: string, overrides: Partial<ViewFailure> = {}): ViewFailure => ({
  file: 'Count.tsx',
  componentType: CT_COUNTER,
  message,
  ...overrides,
})

const rows = (input: Partial<Parameters<typeof viewProblemRows>[0]> = {}) =>
  viewProblemRows({ productViews: productViews(), failures: [], product: model, origin: ORIGIN, ...input })

describe('viewProblemRows', () => {
  it('gives no row for no views and no failure', () => {
    expect(rows()).toEqual([])
    expect(rows({ productViews: undefined })).toEqual([])
  })

  it('gives one row for a component type that does not exist (D7)', () => {
    const views = productViews({
      views: tableOf({ name: 'Count', type: 'ct_missing' }, { name: 'Good', type: CT_COUNTER }),
    })
    expect(rows({ productViews: views })).toEqual([
      {
        severity: 'error',
        source: 'view',
        file: 'Count.view.json',
        message: 'The sidecar Count.view.json names the component type ct_missing, which does not exist.',
        thing: { kind: 'view', view: 'Count.tsx', componentType: 'ct_missing', label: 'View Count' },
      },
    ])
  })

  it('gives no row of D7 when the part product is missing', () => {
    const views = productViews({ views: tableOf({ name: 'Count', type: 'ct_missing' }) })
    expect(rows({ productViews: views, product: undefined })).toEqual([])
  })

  it('gives one row for a failure, with the thing and the label of the component type', () => {
    expect(rows({ failures: [failure('boom')] })).toEqual([
      {
        severity: 'error',
        source: 'view',
        file: 'Count.tsx',
        message: 'boom',
        thing: { kind: 'view', view: 'Count.tsx', componentType: CT_COUNTER, label: 'View Count · Counter' },
      },
    ])
  })

  it('gives the label with no component type label when the part product is missing', () => {
    expect(rows({ failures: [failure('boom')], product: undefined })[0]?.thing).toEqual({
      kind: 'view',
      view: 'Count.tsx',
      componentType: CT_COUNTER,
      label: 'View Count',
    })
  })

  it('adds the label of the component type to a row of the loader', () => {
    const loader: ProductProblem = {
      severity: 'error',
      source: 'view',
      file: 'Count.tsx',
      message: 'The view file cannot be loaded: boom',
      thing: { kind: 'view', view: 'Count.tsx', componentType: CT_COUNTER, label: 'View Count' },
    }
    const result = rows({ productViews: productViews({ problems: [loader] }) })
    expect(result[0]?.thing).toEqual({ ...loader.thing, label: 'View Count · Counter' })
  })

  it('cuts a long message to the limit with an ellipsis', () => {
    const [cut] = rows({ failures: [failure('x'.repeat(5000))] })
    expect(cut.message).toHaveLength(2000)
    expect(cut.message.endsWith('…')).toBe(true)
    expect(rows({ failures: [failure('x'.repeat(2000))] })[0]?.message).toHaveLength(2000)
  })

  it('removes the origin with the prefix, and the prefix, from each text of a row', () => {
    const loader: ProductProblem = {
      severity: 'error',
      source: 'view',
      file: 'Count.tsx',
      message: `Failed to fetch ${ORIGIN}${PREFIX}Count.tsx and ${PREFIX}Other.tsx`,
      thing: { kind: 'view', view: 'Count.tsx', label: `View ${PREFIX}Count` },
    }
    const result = rows({
      productViews: productViews({ problems: [loader] }),
      failures: [failure(`bad ${ORIGIN}${PREFIX}Count.tsx`)],
    })
    expect(result.map((problem) => problem.message)).toEqual([
      'Failed to fetch Count.tsx and Other.tsx',
      'bad Count.tsx',
    ])
    expect(result[0]?.thing?.label).toBe('View Count')
    expect(JSON.stringify(result)).not.toContain('/tmp/game')
  })

  it('removes nothing when the list has no prefix', () => {
    const loader: ProductProblem = { severity: 'error', source: 'view', message: 'See /@fs/x/' }
    const { prefix: _prefix, ...none } = productViews({ problems: [loader] })
    expect(rows({ productViews: none })[0]?.message).toBe('See /@fs/x/')
  })

  it('orders the rows of the loader, then of the component types, then of the failures', () => {
    const views = productViews({
      views: tableOf({ name: 'Count', type: 'ct_missing' }),
      problems: [{ severity: 'error', source: 'view', message: 'loader' }],
    })
    expect(rows({ productViews: views, failures: [failure('thrown')] }).map((problem) => problem.message)).toEqual([
      'loader',
      'The sidecar Count.view.json names the component type ct_missing, which does not exist.',
      'thrown',
    ])
  })
})

describe('useViewProblems', () => {
  const view = useRender()

  const setup = (views: ProductViews | undefined, withFailures = true) => {
    const hub = createHub({ subsystems: [] })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const failures = withFailures ? createViewFailures() : undefined
    const seen: (readonly ProductProblem[])[] = []
    const Probe = () => {
      seen.push(
        useViewProblems({ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => hash }, views, failures),
      )
      return null
    }
    view.draw(<Probe />)
    return { failures, seen }
  }

  it('gives the same list until a failure changes, then a new list', async () => {
    const { failures, seen } = setup(productViews())
    expect(seen.at(-1)).toEqual([])
    const owner = {}
    await act(async () => {
      failures?.add(owner, failure('boom'))
      await Promise.resolve()
    })
    expect(seen.at(-1)?.map((problem) => problem.message)).toEqual(['boom'])
    const last = seen.at(-1)
    await act(async () => {
      failures?.add(owner, failure('boom'))
      await Promise.resolve()
    })
    expect(seen.at(-1)).toBe(last)
    await act(async () => {
      failures?.remove(owner)
      await Promise.resolve()
    })
    expect(seen.at(-1)).toEqual([])
  })

  it('gives the rows of the views with no failure list and no port', () => {
    const views = productViews({ problems: [{ severity: 'error', source: 'view', message: 'loader' }] })
    const { seen } = setup(views, false)
    expect(seen.at(-1)?.map((problem) => problem.message)).toEqual(['loader'])
  })
})
