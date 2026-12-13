import type { Model } from '@thrashplay/wishem-core'
import {
  collectViews,
  Renderer,
  type CollectedView,
  type PortReader,
  type ViewProps,
  type ViewTable,
} from '@thrashplay/wishem-renderer-react'
import { act, isValidElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createViewFailures } from './view-failures.js'
import { failedView, guardViews, isFailedView, isGuardedError, mergeViews } from './view-guard.js'

const CT_NOTE = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const CT_BAR = 'ct_bbbbbbbb-0000-4000-8000-000000000002'
const CT_HOLDER = 'ct_cccccccc-0000-4000-8000-000000000003'
const FLD_TEXT = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const FLD_TITLE = 'fld_bbbbbbbb-0000-4000-8000-000000000012'
const FLD_CHILD = 'fld_cccccccc-0000-4000-8000-000000000013'
const E_NOTE = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E_BAR = 'e_bbbbbbbb-0000-4000-8000-000000000022'
const E_HOLDER = 'e_cccccccc-0000-4000-8000-000000000023'

const component = (id: string, type: string, fields: Record<string, string>) => ({
  id,
  type,
  enabled: true,
  fields,
})

const modelOf = (text: string, title = 'Bar'): Model => ({
  assets: [],
  definitions: [
    { id: CT_NOTE, label: 'Note', fields: [{ id: FLD_TEXT, label: 'text', type: 'string' }] },
    { id: CT_BAR, label: 'Bar', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] },
  ],
  entities: [
    {
      id: E_NOTE,
      enabled: true,
      components: [component('c_00000000-0000-4000-8000-000000000001', CT_NOTE, { [FLD_TEXT]: text })],
    },
    {
      id: E_BAR,
      enabled: true,
      components: [component('c_00000000-0000-4000-8000-000000000002', CT_BAR, { [FLD_TITLE]: title })],
    },
  ],
})

/**
 * A port that holds one model. `set` gives the next model to each listener.
 */
const fakePort = (first: Model) => {
  let model = first
  const listeners = new Set<() => void>()
  const port = {
    read: () => ({ store: model }),
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  } as unknown as PortReader
  return {
    port,
    set: (next: Model) => {
      model = next
      act(() => {
        listeners.forEach((listener) => {
          listener()
        })
      })
    },
  }
}

const tableOf = (
  ...sources: { name: string; type: string; props: Record<string, string>; view: (props: ViewProps) => unknown }[]
): ViewTable =>
  collectViews(
    Object.fromEntries(
      sources.map(({ name, type, props }) => [
        `./${name}.view.json`,
        { default: { kind: 'react', componentType: type, props } },
      ]),
    ),
    Object.fromEntries(sources.map(({ name, view }) => [`./${name}.tsx`, { default: view }])),
  )

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

describe('view guard', () => {
  let container: HTMLDivElement
  let root: Root
  let error: MockInstance<typeof console.error>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
  })

  const lines = (): string[] =>
    error.mock.calls.map((call) => String(call[0])).filter((line) => line.startsWith('wishem:'))

  const draw = (port: PortReader, views: ViewTable) => {
    act(() => {
      root.render(<Renderer port={port} views={views} />)
    })
  }

  const bar = ({ title }: ViewProps) => <header>{text(title)}</header>

  const barSource = { name: 'Bar', type: CT_BAR, props: { title: FLD_TITLE }, view: bar }

  describe('guardViews', () => {
    it('shows ViewError for a view that throws, writes one wishem line, and draws the other pictures', () => {
      const note = () => {
        throw new Error('The note is broken.')
      }
      const views = guardViews(
        tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note }, barSource),
      )
      draw(fakePort(modelOf('hi')).port, views)
      const group = container.querySelector('[role="group"]')
      expect(group?.getAttribute('aria-label')).toBe('The view Note.tsx cannot be drawn.')
      expect(group?.textContent).toContain('The note is broken.')
      expect(container.querySelector('header')?.textContent).toBe('Bar')
      expect(lines()).toEqual(['wishem: the view Note.tsx failed: The note is broken.'])
    })

    it('guards a built-in view that throws', () => {
      const appBar = () => {
        throw new Error('The bar is broken.')
      }
      const views = guardViews(tableOf({ name: 'AppBar', type: CT_BAR, props: { title: FLD_TITLE }, view: appBar }))
      draw(fakePort(modelOf('hi')).port, views)
      expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
        'The view AppBar.tsx cannot be drawn.',
      )
    })

    it('does not reset the boundary for a store change of a different component', () => {
      let runs = 0
      const note = () => {
        runs += 1
        throw new Error('The note is broken.')
      }
      const views = guardViews(
        tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note }, barSource),
      )
      const world = fakePort(modelOf('hi', 'One'))
      draw(world.port, views)
      const before = runs
      world.set(modelOf('hi', 'Two'))
      expect(container.querySelector('header')?.textContent).toBe('Two')
      expect(runs).toBe(before)
      expect(container.querySelector('[role="group"]')).not.toBeNull()
      expect(lines()).toHaveLength(1)
    })

    it('resets the boundary when a field prop of the failed component changes', () => {
      const note = ({ text: value }: ViewProps) => {
        if (value === '') {
          throw new Error('The text is empty.')
        }
        return <p>{`note:${text(value)}`}</p>
      }
      const views = guardViews(tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note }))
      const world = fakePort(modelOf(''))
      draw(world.port, views)
      expect(container.querySelector('[role="group"]')).not.toBeNull()
      world.set(modelOf('Set'))
      expect(container.querySelector('[role="group"]')).toBeNull()
      expect(container.querySelector('p')?.textContent).toBe('note:Set')
    })

    it('keeps one wrapper for an entry that did not change', () => {
      const table = tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: () => null }, barSource)
      const first = guardViews(table)
      const second = guardViews(new Map(table))
      expect(second.get(CT_NOTE)?.view).toBe(first.get(CT_NOTE)?.view)
      expect(first.get(CT_NOTE)?.view).not.toBe(table.get(CT_NOTE)?.view)
      expect(first.get(CT_NOTE)?.view).not.toBe(first.get(CT_BAR)?.view)
      const changed: CollectedView = { ...(table.get(CT_NOTE) as CollectedView), view: () => null }
      expect(guardViews(new Map([[CT_NOTE, changed]])).get(CT_NOTE)?.view).not.toBe(first.get(CT_NOTE)?.view)
    })

    it('keeps the state of a wrapper when the second table draws', () => {
      const views = tableOf(barSource)
      const world = fakePort(modelOf('hi'))
      draw(world.port, guardViews(views))
      const header = container.querySelector('header')
      draw(world.port, guardViews(new Map(views)))
      expect(container.querySelector('header')).toBe(header)
    })

    it('calls onFailure once for each pair of file and message', () => {
      const onFailure = vi.fn()
      const note = ({ text: value }: ViewProps) => {
        throw new Error(`bad ${text(value)}`)
      }
      const views = guardViews(
        tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note }, barSource),
        onFailure,
      )
      const world = fakePort(modelOf('one'))
      draw(world.port, views)
      world.set(modelOf('one', 'Two'))
      expect(onFailure.mock.calls).toEqual([['Note.tsx', 'bad one']])
      world.set(modelOf('two'))
      expect(onFailure.mock.calls).toEqual([
        ['Note.tsx', 'bad one'],
        ['Note.tsx', 'bad two'],
      ])
      world.set(modelOf('one'))
      expect(onFailure).toHaveBeenCalledTimes(2)
      expect(lines()).toEqual([
        'wishem: the view Note.tsx failed: bad one',
        'wishem: the view Note.tsx failed: bad two',
      ])
    })

    it('writes one console line for each new pair of file and message', () => {
      const note = ({ text: value }: ViewProps) => {
        throw new Error(`bad ${text(value)}`)
      }
      const views = guardViews(
        tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note }, barSource),
      )
      const world = fakePort(modelOf('one'))
      draw(world.port, views)
      world.set(modelOf('one', 'Two'))
      expect(lines()).toEqual(['wishem: the view Note.tsx failed: bad one'])
      world.set(modelOf('two'))
      expect(lines()).toEqual([
        'wishem: the view Note.tsx failed: bad one',
        'wishem: the view Note.tsx failed: bad two',
      ])
      world.set(modelOf('one'))
      expect(lines()).toHaveLength(2)
    })

    it('does not break the other views when one pair fails', () => {
      const onFailure = vi.fn()
      const note = () => {
        throw new Error('no')
      }
      const views = guardViews(
        tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note }, barSource),
        onFailure,
      )
      draw(fakePort(modelOf('hi')).port, views)
      expect(container.querySelector('header')?.textContent).toBe('Bar')
      expect(onFailure).toHaveBeenCalledExactlyOnceWith('Note.tsx', 'no')
    })

    it('tells a later onFailure about a failure that the first table reported', () => {
      const note = () => {
        throw new Error('early')
      }
      const table = tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note })
      const world = fakePort(modelOf('hi'))
      draw(world.port, guardViews(table))
      const onFailure = vi.fn()
      guardViews(table, onFailure)
      expect(onFailure).toHaveBeenCalledExactlyOnceWith('Note.tsx', 'early')
      guardViews(table, onFailure)
      expect(onFailure).toHaveBeenCalledOnce()
    })

    it('shows the error of a held entity inside its holder', () => {
      const holder = ({ child }: ViewProps) => <section data-holder>{child as ReactNode}</section>
      const note = () => {
        throw new Error('held broken')
      }
      const model: Model = {
        assets: [],
        definitions: [
          { id: CT_HOLDER, label: 'Holder', fields: [{ id: FLD_CHILD, label: 'child', type: 'reference' }] },
          { id: CT_NOTE, label: 'Note', fields: [{ id: FLD_TEXT, label: 'text', type: 'string' }] },
        ],
        entities: [
          {
            id: E_HOLDER,
            enabled: true,
            components: [component('c_00000000-0000-4000-8000-000000000003', CT_HOLDER, { [FLD_CHILD]: E_NOTE })],
          },
          {
            id: E_NOTE,
            enabled: true,
            components: [component('c_00000000-0000-4000-8000-000000000004', CT_NOTE, { [FLD_TEXT]: 'x' })],
          },
        ],
      }
      const views = guardViews(
        tableOf(
          { name: 'Holder', type: CT_HOLDER, props: { child: FLD_CHILD }, view: holder },
          { name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note },
        ),
      )
      draw(fakePort(model).port, views)
      const inside = container.querySelector('[data-holder] [role="group"]')
      expect(inside?.getAttribute('aria-label')).toBe('The view Note.tsx cannot be drawn.')
    })
  })

  describe('the failure list', () => {
    const E_NOTE_2 = 'e_dddddddd-0000-4000-8000-000000000024'

    const emptyNote = ({ text: value }: ViewProps) => {
      if (value === '') {
        throw new Error('The text is empty.\nSecond line.')
      }
      return <p>{`note:${text(value)}`}</p>
    }
    const noteSource = { name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: emptyNote }

    const twoNotes = (first: string, second: string): Model => {
      const model = modelOf(first)
      return {
        ...model,
        entities: [
          ...model.entities,
          {
            id: E_NOTE_2,
            enabled: true,
            components: [component('c_00000000-0000-4000-8000-000000000005', CT_NOTE, { [FLD_TEXT]: second })],
          },
        ],
      }
    }

    it('adds a failure with the file, the component type, and the first line of the message', () => {
      const failures = createViewFailures()
      draw(fakePort(modelOf('')).port, guardViews(tableOf(noteSource, barSource), undefined, failures))
      expect(failures.current()).toEqual([{ file: 'Note.tsx', componentType: CT_NOTE, message: 'The text is empty.' }])
    })

    it('removes the failure when a draw follows a change of a field', () => {
      const failures = createViewFailures()
      const world = fakePort(modelOf(''))
      draw(world.port, guardViews(tableOf(noteSource), undefined, failures))
      expect(failures.current()).toHaveLength(1)
      world.set(modelOf('Set'))
      expect(container.querySelector('p')?.textContent).toBe('note:Set')
      expect(failures.current()).toEqual([])
      world.set(modelOf(''))
      expect(failures.current()).toHaveLength(1)
    })

    it('removes the failure when the boundary unmounts', () => {
      const failures = createViewFailures()
      const views = guardViews(tableOf(noteSource), undefined, failures)
      draw(fakePort(modelOf('')).port, views)
      expect(failures.current()).toHaveLength(1)
      act(() => {
        root.render(null)
      })
      expect(failures.current()).toEqual([])
    })

    it('gives one failure for two boundaries with the same message, until both draw', () => {
      const failures = createViewFailures()
      const world = fakePort(twoNotes('', ''))
      draw(world.port, guardViews(tableOf(noteSource), undefined, failures))
      expect(container.querySelectorAll('[role="group"]')).toHaveLength(2)
      expect(failures.current()).toHaveLength(1)
      world.set(twoNotes('One', ''))
      expect(container.querySelectorAll('[role="group"]')).toHaveLength(1)
      expect(failures.current()).toHaveLength(1)
      world.set(twoNotes('One', 'Two'))
      expect(failures.current()).toEqual([])
    })

    it('adds no failure for a failedView', () => {
      const failures = createViewFailures()
      const table = tableOf({
        name: 'Note',
        type: CT_NOTE,
        props: { text: FLD_TEXT },
        view: failedView('Note.tsx', 'The file has an error.') as (props: ViewProps) => unknown,
      })
      draw(fakePort(modelOf('hi')).port, guardViews(table, undefined, failures))
      expect(container.querySelector('[role="group"]')?.textContent).toContain('The file has an error.')
      expect(failures.current()).toEqual([])
    })

    it('keeps one wrapper for an entry that did not change, with the same list', () => {
      const failures = createViewFailures()
      const table = tableOf(noteSource)
      expect(guardViews(new Map(table), undefined, failures).get(CT_NOTE)?.view).toBe(
        guardViews(table, undefined, failures).get(CT_NOTE)?.view,
      )
    })

    it('keeps the behavior with no list', () => {
      draw(fakePort(modelOf('')).port, guardViews(tableOf(noteSource)))
      expect(container.querySelector('[role="group"]')?.textContent).toContain('The text is empty.')
    })
  })

  describe('a view with a reference field', () => {
    const FLD_LIST = 'fld_dddddddd-0000-4000-8000-000000000014'
    const E_BAD = 'e_dddddddd-0000-4000-8000-000000000024'

    const holderModel = (type: 'reference' | 'reference-list', target: string, title = 'Bar'): Model => ({
      assets: [],
      definitions: [
        { id: CT_HOLDER, label: 'Holder', fields: [{ id: FLD_LIST, label: 'child', type }] },
        { id: CT_NOTE, label: 'Note', fields: [{ id: FLD_TEXT, label: 'text', type: 'string' }] },
        { id: CT_BAR, label: 'Bar', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] },
      ],
      entities: [
        {
          id: E_HOLDER,
          enabled: true,
          components: [
            {
              id: 'c_00000000-0000-4000-8000-000000000003',
              type: CT_HOLDER,
              enabled: true,
              fields: { [FLD_LIST]: type === 'reference' ? target : [target] },
            },
          ],
        },
        {
          id: E_NOTE,
          enabled: true,
          components: [component('c_00000000-0000-4000-8000-000000000004', CT_NOTE, { [FLD_TEXT]: 'x' })],
        },
        {
          id: E_BAD,
          enabled: true,
          components: [component('c_00000000-0000-4000-8000-000000000005', CT_NOTE, { [FLD_TEXT]: 'bad' })],
        },
        {
          id: E_BAR,
          enabled: true,
          components: [component('c_00000000-0000-4000-8000-000000000002', CT_BAR, { [FLD_TITLE]: title })],
        },
      ],
    })

    /**
     * Whether the picture holds the entity `E_BAD`.
     */
    const holdsBad = (node: unknown): boolean => {
      if (Array.isArray(node)) {
        return node.some(holdsBad)
      }
      if (!isValidElement<{ children?: unknown; 'data-wishem-entity'?: string }>(node)) {
        return false
      }
      return node.props['data-wishem-entity'] === E_BAD || holdsBad(node.props.children)
    }

    const setup = (type: 'reference' | 'reference-list') => {
      let runs = 0
      const holder = ({ child }: ViewProps) => {
        runs += 1
        if (holdsBad(child)) {
          throw new Error('The child is bad.')
        }
        return <section data-holder>{child as ReactNode}</section>
      }
      const views = guardViews(
        tableOf(
          { name: 'Holder', type: CT_HOLDER, props: { child: FLD_LIST }, view: holder },
          {
            name: 'Note',
            type: CT_NOTE,
            props: { text: FLD_TEXT },
            view: (props: ViewProps) => <b>{text(props.text)}</b>,
          },
          barSource,
        ),
      )
      const world = fakePort(holderModel(type, E_BAD, 'One'))
      draw(world.port, views)
      return { world, runs: () => runs }
    }

    it.each(['reference', 'reference-list'] as const)(
      'keeps the boundary of a %s view for a store change of a different component',
      (type) => {
        const { world, runs } = setup(type)
        expect(container.querySelector('[role="group"]')).not.toBeNull()
        const before = runs()
        world.set(holderModel(type, E_BAD, 'Two'))
        expect(container.querySelector('header')?.textContent).toBe('Two')
        expect(runs()).toBe(before)
        expect(container.querySelector('[role="group"]')).not.toBeNull()
        expect(lines()).toHaveLength(1)
      },
    )

    it.each(['reference', 'reference-list'] as const)(
      'resets the boundary of a %s view when the reference field changes',
      (type) => {
        const { world } = setup(type)
        world.set(holderModel(type, E_NOTE, 'One'))
        expect(container.querySelector('[role="group"]')).toBeNull()
        expect(container.querySelector('[data-holder] b')?.textContent).toBe('x')
      },
    )
  })

  describe('isGuardedError', () => {
    it('is true for an error that a boundary of the guard caught, and false for another', () => {
      const failure = new Error('guarded')
      const note = () => {
        throw failure
      }
      draw(
        fakePort(modelOf('hi')).port,
        guardViews(tableOf({ name: 'Note', type: CT_NOTE, props: { text: FLD_TEXT }, view: note })),
      )
      expect(isGuardedError(failure)).toBe(true)
      expect(isGuardedError(new Error('guarded'))).toBe(false)
      expect(isGuardedError('text')).toBe(false)
    })
  })
})

describe('mergeViews', () => {
  const entry = (name: string, type: string): CollectedView => ({
    sidecar: `${name}.view.json`,
    componentType: type,
    props: {},
    view: () => null,
  })

  it('replaces the built-in view of a component type with the project view and keeps the others', () => {
    const builtIn: ViewTable = new Map([
      ['ct_a', entry('AppBar', 'ct_a')],
      ['ct_b', entry('Other', 'ct_b')],
    ])
    const project: ViewTable = new Map([['ct_a', entry('Mine', 'ct_a')]])
    const merged = mergeViews(builtIn, project)
    expect(merged.get('ct_a')?.sidecar).toBe('Mine.view.json')
    expect(merged.get('ct_b')).toBe(builtIn.get('ct_b'))
    expect(builtIn.get('ct_a')?.sidecar).toBe('AppBar.view.json')
  })

  it('adds a project view of a new component type', () => {
    const merged = mergeViews(new Map(), new Map([['ct_n', entry('Note', 'ct_n')]]))
    expect([...merged.keys()]).toEqual(['ct_n'])
  })
})

describe('failedView', () => {
  it('throws the message at a draw', () => {
    const View = failedView('Note.tsx', 'It failed.')
    expect(() => (View as (props: ViewProps) => unknown)({} as ViewProps)).toThrow('It failed.')
  })
})

describe('isFailedView', () => {
  it('is true for a view that failedView made, and false for another', () => {
    expect(isFailedView(failedView('Note.tsx', 'It failed.'))).toBe(true)
    expect(isFailedView(() => null)).toBe(false)
    expect(isFailedView(undefined)).toBe(false)
  })
})
